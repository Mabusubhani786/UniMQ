import { randomBytes, scrypt, timingSafeEqual } from "node:crypto"
import { once } from "node:events"
import { createServer, type Server } from "node:net"
import { Duplex, Transform } from "node:stream"
import { Aedes, type Client } from "aedes"
import { z } from "zod"
import {
  ApiError,
  filter,
  matchesFilter,
  payloadLimit,
  topic,
} from "./input.ts"
import { claimBrokerRuntime } from "./ownership.ts"
import { withDatabase } from "./profiles.ts"

const aclFilter = filter.refine(
  (value) => !value.startsWith("$"),
  "System and shared topics are unavailable on the embedded broker"
)
export const embeddedBrokerInput = z.strictObject({
  port: z.number().int().min(1024).max(65535),
  principals: z
    .array(
      z.strictObject({
        username: z.string().regex(/^[a-zA-Z0-9._-]{1,64}$/),
        password: z.string().min(16).max(128),
        publish: z.array(aclFilter).max(32),
        subscribe: z.array(aclFilter).max(32),
      })
    )
    .min(1)
    .max(8)
    .refine(
      (values) =>
        new Set(values.map(({ username }) => username)).size === values.length,
      "Broker usernames must be unique"
    ),
})

type RunningBroker = {
  broker: Aedes
  server: Server
  port: number
  received: number
  stopping?: Promise<void>
}
const runtime = globalThis as typeof globalThis & {
  unimqEmbedded?: RunningBroker
  unimqEmbeddedStarting?: boolean
}

export function embeddedStatus() {
  const active = runtime.unimqEmbedded
  return {
    state: runtime.unimqEmbeddedStarting
      ? "starting"
      : active?.stopping
        ? "stopping"
        : active
          ? "running"
          : "stopped",
    host: "127.0.0.1",
    port: active?.port ?? null,
    clients: active?.broker.connectedClients ?? 0,
    received: active?.received ?? 0,
  }
}

function derive(password: string | Buffer, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 32, (error, key) =>
      error ? reject(error) : resolve(key)
    )
  )
}

function packetLimit() {
  let state: "header" | "length" | "body" = "header"
  let remaining = 0
  let multiplier = 1
  return new Transform({
    transform(chunk: Buffer, _, callback) {
      for (let index = 0; index < chunk.length;) {
        if (state === "header") {
          index++
          state = "length"
          remaining = 0
          multiplier = 1
          continue
        }
        if (state === "length") {
          const byte = chunk[index++]!
          remaining += (byte & 0x7f) * multiplier
          if (
            remaining > payloadLimit + 65536 ||
            (multiplier === 128 ** 3 && byte & 0x80)
          ) {
            callback(new Error("MQTT packet limit exceeded"))
            return
          }
          if (byte & 0x80) multiplier *= 128
          else state = remaining ? "body" : "header"
          continue
        }
        const available = Math.min(remaining, chunk.length - index)
        index += available
        remaining -= available
        if (!remaining) state = "header"
      }
      callback(null, chunk)
    },
  })
}

export async function startEmbeddedBroker(
  input: z.infer<typeof embeddedBrokerInput>
) {
  if (runtime.unimqEmbedded || runtime.unimqEmbeddedStarting)
    throw new ApiError(409, "The embedded broker already has a listener")
  withDatabase((db) =>
    db
      .transaction(() => {
        claimBrokerRuntime(db)
        db.prepare(
          `UPDATE feature_gates SET enabled=1,approval_ref='Q13 local operator',updated_at_ms=?
      WHERE feature_key='embedded_broker'`
        ).run(Date.now())
      })
      .immediate()
  )
  runtime.unimqEmbeddedStarting = true
  let broker: Aedes | undefined
  try {
    const principals = new Map(
      await Promise.all(
        input.principals.map(
          async ({ username, password, publish, subscribe }) => {
            const salt = randomBytes(16)
            return [
              username,
              {
                salt,
                digest: await derive(password, salt),
                publish,
                subscribe,
              },
            ] as const
          }
        )
      )
    )
    type Principal = NonNullable<ReturnType<typeof principals.get>>
    const clients = new WeakMap<
      Client,
      { principal: Principal; subscriptions: Set<string> }
    >()
    const ids = new Map<string, Client>()
    const dummySalt = randomBytes(16)
    broker = await Aedes.createBroker({
      connectTimeout: 5000,
      drainTimeout: 5000,
      keepaliveLimit: 60,
      maxClientsIdLength: 64,
      concurrency: 16,
      queueLimit: 16,
      preConnect: (_, packet, done) =>
        done(
          null,
          packet.clean === true && packet.protocolVersion === 4 && !packet.will
        ),
      authenticate(client, username, password, done) {
        if (!username || !password || password.length > 512)
          return done(null, false)
        const principal = principals.get(username)
        void derive(password, principal?.salt ?? dummySalt).then(
          (digest) => {
            const accepted =
              principal &&
              timingSafeEqual(principal.digest, digest) &&
              !ids.has(client.id) &&
              !client.closed
            digest.fill(0)
            if (!accepted || !principal) return done(null, false)
            ids.set(client.id, client)
            clients.set(client, { principal, subscriptions: new Set() })
            client.conn.once("close", () => {
              if (ids.get(client.id) === client) ids.delete(client.id)
            })
            done(null, true)
          },
          () => done(null, false)
        )
      },
      authorizePublish(client, packet, done) {
        const allowed = client && clients.get(client)?.principal.publish
        if (
          !packet.retain &&
          packet.payload.length <= payloadLimit &&
          !packet.topic.startsWith("$") &&
          topic.safeParse(packet.topic).success &&
          allowed?.some((rule) => matchesFilter(packet.topic, rule))
        )
          done(null)
        else done(new Error("Publish denied"))
      },
      authorizeSubscribe(client, subscription, done) {
        const session = clients.get(client)
        const requested = subscription.topic
        if (
          !session ||
          !aclFilter.safeParse(requested).success ||
          (!session.subscriptions.has(requested) &&
            session.subscriptions.size >= 32) ||
          !session.principal.subscribe.some(
            (rule) =>
              rule === requested ||
              (!/[+#]/.test(requested) && matchesFilter(requested, rule))
          )
        )
          return done(null, null)
        session.subscriptions.add(requested)
        done(null, subscription)
      },
      authorizeForward(client, packet) {
        return clients
          .get(client)
          ?.principal.subscribe.some((rule) =>
            matchesFilter(packet.topic, rule)
          )
          ? packet
          : null
      },
    })
    broker.on("unsubscribe", (filters, client) => {
      for (const filter of filters)
        clients.get(client)?.subscriptions.delete(filter)
    })
    const active = broker
    const server = createServer((socket) => {
      const inbound = packetLimit()
      const stream = Duplex.from({
        readable: socket.pipe(inbound),
        writable: socket,
      })
      inbound.on("error", () => stream.destroy())
      socket.on("error", () => stream.destroy())
      socket.on("close", () => stream.destroy())
      stream.on("error", () => socket.destroy())
      stream.on("close", () => socket.destroy())
      socket.setTimeout(90_000, () => socket.destroy())
      active.handle(stream)
    })
    server.maxConnections = 16
    server.listen(input.port, "127.0.0.1")
    await once(server, "listening")
    const running: RunningBroker = { broker: active, server, port: input.port, received: 0 }
    active.on("publish", (_, client) => {
      if (client) running.received++
    })
    server.on("error", () => {
      void stopEmbeddedBroker()
    })
    runtime.unimqEmbedded = running
    return embeddedStatus()
  } catch (error) {
    if (broker) await new Promise<void>((resolve) => broker?.close(resolve))
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "EADDRINUSE"
    )
      throw new ApiError(409, "The embedded broker port is already in use")
    throw new ApiError(503, "The embedded broker could not start")
  } finally {
    runtime.unimqEmbeddedStarting = false
  }
}

export async function stopEmbeddedBroker() {
  if (runtime.unimqEmbeddedStarting)
    throw new ApiError(409, "The embedded broker is still starting")
  const active = runtime.unimqEmbedded
  if (active) {
    active.stopping ??= Promise.all([
      new Promise<void>((resolve) => active.server.close(() => resolve())),
      new Promise<void>((resolve) => active.broker.close(resolve)),
    ]).then(() => undefined)
    await active.stopping
    if (runtime.unimqEmbedded === active) delete runtime.unimqEmbedded
  }
  return embeddedStatus()
}
