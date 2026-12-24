import { createHash, randomUUID, X509Certificate } from "node:crypto"
import type { ClientRequest } from "node:http"
import { TLSSocket, type ConnectionOptions } from "node:tls"
import {
  connect,
  ErrorWithSubackPacket,
  type IClientOptions,
  type IConnackPacket,
  type MqttClient,
} from "mqtt"
import type { z } from "zod"
import {
  ApiError,
  payloadBytes,
  payloadLimit,
  type credentials,
  type publication,
  type subscription,
} from "./input.ts"
import { notifyWorkbench } from "./updates.ts"
import { passwordVault } from "./password-vault.ts"
import { stopLiveExport, writeLiveExport } from "./live-export.ts"
import { jsonPayloadTree, type PayloadNode } from "./structured-payload.ts"
import { inspectPayload } from "./payload.ts"
import { claimBrokerRuntime } from "./ownership.ts"
import {
  getProfile,
  isWorkspaceProfile,
  savedPasswordHandle,
  withDatabase,
  type Sqlite,
} from "./profiles.ts"

interface Connection {
  profileId: string
  generationId: string
  connectionOnly: boolean
  sessionId: string
  revision: number
  client: MqttClient
  state: "connecting" | "connected"
  busy: boolean
  stopping: boolean
  workspaceView?: WorkspaceView
  workspacePublishes?: Map<
    string,
    { fingerprint: string; result: Promise<{ id: string; state: string }> }
  >
}

interface Observation {
  sequence: number
  receivedAt: number
  qos: number
  retained: boolean
  size: number
  preview: Buffer
  summary: string
}
interface WorkspaceMessage extends Observation {
  id: string
  topic: string
  messages: number
  recent: Observation[]
}
interface WorkspaceView {
  filters: Set<string>
  topics: Map<string, WorkspaceMessage>
  bytes: number
  started: boolean
  sequence: number
}

const workspaceTopicLimit = 512
const workspaceBufferBytes = 16 * 1024 * 1024
const recentMessageLimit = 50
const messageSummaryBytes = 160

function messageSize(message: WorkspaceMessage, after = 0) {
  if (message.sequence <= after) return 0
  let bytes = message.topic.length * 2
  for (const record of message.recent) {
    if (record.sequence <= after) break
    bytes += record.preview.length + 2 * record.summary.length + 96
  }
  return bytes
}

type ConnectCredentials = z.infer<typeof credentials>
interface Retry {
  timer: ReturnType<typeof setTimeout>
  attempt: number
}
const runtime = globalThis as typeof globalThis & {
  unimqConnections?: Map<string, Connection>
  unimqRetries?: Map<string, Retry>
}
const connections = (runtime.unimqConnections ??= new Map<string, Connection>())
const retries = (runtime.unimqRetries ??= new Map<string, Retry>())
const transientCodes = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EPIPE",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETUNREACH",
  136,
  137,
  139,
])

function cancelRetry(profileId: string) {
  const pending = retries.get(profileId)
  if (pending) clearTimeout(pending.timer)
  if (retries.delete(profileId)) notifyWorkbench({ profileId })
}

function scheduleRetry(
  profileId: string,
  revision: number,
  auth: ConnectCredentials,
  attempt: number
) {
  if (attempt > 5 || retries.has(profileId) || connections.has(profileId))
    return
  const delay = Math.round(
    Math.min(30_000, 1000 * 2 ** (attempt - 1)) * (0.8 + Math.random() * 0.4)
  )
  const timer = setTimeout(() => {
    cancelRetry(profileId)
    void connectProfile(profileId, auth, { revision, attempt }).catch(() => {
      // The connection lifecycle schedules another attempt only for a transient failure.
    })
  }, delay)
  timer.unref()
  retries.set(profileId, { timer, attempt })
  notifyWorkbench({ profileId })
}

type Profile = ReturnType<typeof getProfile>
type Subscribe = z.infer<typeof subscription>
type Publish = z.infer<typeof publication>
interface Intent extends Subscribe {
  id: string
  revision: number
  desired: number
}
type IntentRow = Omit<
  Intent,
  "noLocal" | "retainAsPublished" | "identifier"
> & {
  noLocal: number
  retainAsPublished: number
  identifier: number | null
}
function intentOptions(intent: Subscribe) {
  return {
    qos: intent.qos,
    nl: intent.noLocal,
    rap: intent.retainAsPublished,
    rh: intent.retainHandling,
    properties:
      intent.identifier === undefined
        ? undefined
        : { subscriptionIdentifier: intent.identifier },
  }
}

function optionsFor(p: Profile, auth: ConnectCredentials) {
  const secure = p.transport === "tls" || p.transport === "wss"
  const allowed = (process.env.UNIMQ_BROKER_ENDPOINTS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
  const authority = p.host.includes(":")
    ? `[${p.host}]:${p.port}`
    : `${p.host}:${p.port}`
  if (
    p.host !== "127.0.0.1" &&
    p.host !== "::1" &&
    !allowed.includes(authority)
  ) {
    throw new ApiError(
      403,
      "This broker endpoint is not configured in UNIMQ_BROKER_ENDPOINTS"
    )
  }
  if (!secure && !(auth.allowPlaintext ?? p.allowPlaintext === 1))
    throw new ApiError(
      400,
      "Confirm the unencrypted connection before connecting"
    )
  if (!secure && (auth.cert || auth.key || auth.pfx))
    throw new ApiError(
      400,
      "Client certificates require MQTT over TLS or secure WebSocket"
    )
  if (auth.password !== undefined && p.username === null)
    throw new ApiError(400, "Set a username before supplying a password")
  const savedPassword = savedPasswordHandle(p)
  if (
    (p.passwordSecretId && !savedPassword) ||
    p.clientIdentityId ||
    p.websocketSecretId
  )
    throw new ApiError(
      409,
      "This profile requires a credential store unavailable to this runtime"
    )
  const ca = p.trustSetId
    ? withDatabase(
        (sqlite) =>
          (
            sqlite
              .prepare(
                `SELECT c.der_bytes AS der FROM ca_certificates c JOIN ca_trust_members m USING(profile_id,ca_id)
       WHERE m.profile_id=? AND m.trust_set_id=?`
              )
              .all(p.id, p.trustSetId) as { der: Buffer }[]
          ).map(({ der }) => new X509Certificate(der).toString()),
        true
      )
    : undefined
  if (ca?.length === 0)
    throw new ApiError(409, "The profile has an empty custom trust store")
  return {
    protocol: ({ tcp: "mqtt", tls: "mqtts", ws: "ws", wss: "wss" } as const)[
      p.transport
    ],
    port: p.port,
    path: p.websocketPath ?? undefined,
    hostname:
      p.host.includes(":") && (p.transport === "ws" || p.transport === "wss")
        ? `[${p.host}]`
        : p.host,
    clientId: p.clientId,
    protocolVersion: p.protocol === "5.0" ? 5 : 4,
    clean: Boolean(p.cleanStart),
    reconnectPeriod: 0,
    connectTimeout: 8000,
    keepalive: 30,
    resubscribe: false,
    manualConnect: true,
    queueQoSZero: false,
    username: p.username ?? undefined,
    password:
      auth.password ??
      (savedPassword ? passwordVault.read(savedPassword) : undefined),
    cert: auth.cert,
    key: auth.key,
    pfx: auth.pfx ? Buffer.from(auth.pfx, "base64") : undefined,
    passphrase: auth.passphrase,
    ca,
    rejectUnauthorized: true,
    minVersion: "TLSv1.2",
    properties:
      p.protocol === "5.0"
        ? {
            maximumPacketSize: payloadLimit + 65536,
            receiveMaximum: 16,
            sessionExpiryInterval: p.sessionExpiry ?? 0,
          }
        : undefined,
  } satisfies IClientOptions &
    Pick<ConnectionOptions, "pfx" | "passphrase" | "minVersion">
}

export function connectionStatus(profileId: string) {
  const active = connections.get(profileId)
  return {
    state:
      active?.state ??
      (retries.has(profileId) ? "reconnecting" : "disconnected"),
    reconnectAttempt: retries.get(profileId)?.attempt ?? 0,
    generationId: active && !active.connectionOnly ? active.generationId : null,
  }
}

function finish(
  connection: Connection,
  state: "closed" | "failed",
  reason: "broker_closed" | "connection_failed" | null
) {
  if (connections.get(connection.profileId) !== connection) return
  connections.delete(connection.profileId)
  stopLiveExport(connection.profileId)
  notifyWorkbench({ profileId: connection.profileId })
  if (connection.connectionOnly) return
  withDatabase((sqlite) =>
    sqlite
      .transaction(() => {
        const now = Date.now()
        sqlite
          .prepare(
            `UPDATE connection_generations SET state=?,ended_at_ms=?,reason_code=?
      WHERE profile_id=? AND generation_id=? AND ended_at_ms IS NULL`
          )
          .run(
            state,
            now,
            reason,
            connection.profileId,
            connection.generationId
          )
        sqlite
          .prepare(
            "UPDATE mqtt_sessions SET state='disconnected' WHERE profile_id=? AND session_id=? AND state='active'"
          )
          .run(connection.profileId, connection.sessionId)
        sqlite
          .prepare(
            `UPDATE publish_operations SET state='unknown',updated_at_ms=?,reason_code='connection_closed'
      WHERE profile_id=? AND generation_id=? AND state IN ('reserved','submitted')`
          )
          .run(now, connection.profileId, connection.generationId)
      })
      .immediate()
  )
}

function observe(
  connection: Connection,
  topic: string,
  payload: Buffer,
  packet: { qos: number; retain: boolean }
) {
  if (
    connections.get(connection.profileId) !== connection ||
    connection.stopping
  )
    return

  const view = (connection.workspaceView ??= {
    filters: new Set(),
    topics: new Map(),
    bytes: 0,
    started: false,
    sequence: 0,
  })
  const previous = view.topics.get(topic)
  if (previous) {
    view.bytes -= messageSize(previous)
    view.topics.delete(topic)
  }
  const observation: Observation = {
    sequence: ++view.sequence,
    receivedAt: Date.now(),
    qos: packet.qos,
    retained: packet.retain,
    size: payload.length,
    preview: Buffer.from(payload),
    summary: payload
      .subarray(0, messageSummaryBytes)
      .toString("utf8")
      .replace(/\s+/g, " ")
      .trim(),
  }
  const message: WorkspaceMessage = {
    ...observation,
    id: previous?.id ?? randomUUID(),
    topic,
    messages: (previous?.messages ?? 0) + 1,
    recent: [observation, ...(previous?.recent ?? [])].slice(
      0,
      recentMessageLimit
    ),
  }
  writeLiveExport(connection.profileId, message, payload)
  while (
    message.recent.length > 1 &&
    messageSize(message) > workspaceBufferBytes
  )
    message.recent.pop()
  view.topics.set(topic, message)
  view.bytes += messageSize(message)
  while (
    view.topics.size > workspaceTopicLimit ||
    (view.topics.size > 1 && view.bytes > workspaceBufferBytes)
  ) {
    const oldest = view.topics.values().next().value!
    view.bytes -= messageSize(oldest)
    view.topics.delete(oldest.topic)
  }

  notifyWorkbench({ profileId: connection.profileId, liveOnly: true })
}

function deadline<T>(promise: Promise<T>, ms = 8000): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new ApiError(
              502,
              "The broker did not confirm the operation in time"
            )
          ),
        ms
      )
    }),
  ]).finally(() => clearTimeout(timer))
}

function generationConnected(
  connection: Connection,
  negotiated: "1.2" | "1.3" | null,
  packet: IConnackPacket
) {
  withDatabase((sqlite) =>
    sqlite
      .transaction(() => {
        const current = getProfile(sqlite, connection.profileId)
        if (current.revision !== connection.revision)
          throw new ApiError(409, "Broker profile changed while connecting")
        if (packet.sessionPresent) {
          const existing = sqlite
            .prepare(
              `SELECT s.session_id AS id FROM mqtt_sessions s
            JOIN profile_revisions r ON r.profile_id=s.profile_id AND r.revision=s.origin_revision
            WHERE s.profile_id=? AND s.state='disconnected' AND s.client_id=? AND s.protocol=?
              AND r.host=? AND r.port=? AND r.transport=? AND r.websocket_path IS ?
            ORDER BY s.created_at_ms DESC LIMIT 1`
            )
            .get(
              current.id,
              current.clientId,
              current.protocol,
              current.host,
              current.port,
              current.transport,
              current.websocketPath
            ) as { id: string } | undefined
          if (!existing || current.cleanStart)
            throw new ApiError(
              409,
              "The broker resumed an unrecognized session. Enable clean sessions to reset it."
            )
          sqlite
            .prepare(
              "UPDATE mqtt_sessions SET state='active' WHERE profile_id=? AND session_id=?"
            )
            .run(current.id, existing.id)
          connection.sessionId = existing.id
        } else {
          sqlite
            .prepare(
              `UPDATE mqtt_sessions SET state='invalidated' WHERE profile_id=? AND client_id=?
            AND protocol=? AND state='disconnected' AND origin_revision IN
            (SELECT revision FROM profile_revisions WHERE profile_id=? AND host=? AND port=? AND transport=? AND websocket_path IS ?)`
            )
            .run(
              current.id,
              current.clientId,
              current.protocol,
              current.id,
              current.host,
              current.port,
              current.transport,
              current.websocketPath
            )
          sqlite
            .prepare(
              `INSERT INTO mqtt_sessions (profile_id,session_id,origin_revision,client_id,protocol,state,created_at_ms)
            VALUES (?,?,?,?,?,'active',?)`
            )
            .run(
              current.id,
              connection.sessionId,
              current.revision,
              current.clientId,
              current.protocol,
              Date.now()
            )
        }
        sqlite
          .prepare(
            `UPDATE connection_generations SET state='connected',session_id=?,tls_verified=?,negotiated_tls=?,
      connack_accepted=1,session_present=?,effective_max_qos=?,effective_receive_max=?,effective_packet_max=?,
      retain_available=?,wildcard_available=?,shared_available=?,subid_available=?
      WHERE profile_id=? AND generation_id=?`
          )
          .run(
            connection.sessionId,
            Number(negotiated !== null),
            negotiated,
            Number(packet.sessionPresent),
            packet.properties?.maximumQoS ?? null,
            packet.properties?.receiveMaximum ?? null,
            packet.properties?.maximumPacketSize ?? null,
            packet.properties?.retainAvailable === undefined
              ? null
              : Number(packet.properties.retainAvailable),
            packet.properties?.wildcardSubscriptionAvailable === undefined
              ? null
              : Number(packet.properties.wildcardSubscriptionAvailable),
            packet.properties?.sharedSubscriptionAvailable === undefined
              ? null
              : Number(packet.properties.sharedSubscriptionAvailable),
            packet.properties?.subscriptionIdentifiersAvailable === undefined
              ? null
              : Number(packet.properties.subscriptionIdentifiersAvailable),
            current.id,
            connection.generationId
          )
      })
      .immediate()
  )
  connection.state = "connected"
}

function brokerConnectError(code: unknown) {
  switch (code) {
    case 4:
    case 5:
    case 134:
    case 135:
      return new ApiError(
        403,
        "The broker rejected authentication. Check the username and password, and confirm the account can connect."
      )
    case 1:
    case 132:
      return new ApiError(
        502,
        "The broker rejected the MQTT version. Try MQTT 3.1.1 in the connection settings."
      )
    case "ECONNREFUSED":
      return new ApiError(
        502,
        "The broker port refused the connection. Check the host, port, and transport."
      )
    case "ETIMEDOUT":
      return new ApiError(
        502,
        "The broker did not respond in time. Check the endpoint and network."
      )
    case "ERR_TLS_CERT_ALTNAME_INVALID":
      return new ApiError(
        502,
        "The broker certificate does not match the host. Use the hostname in its certificate."
      )
    case "CERT_HAS_EXPIRED":
    case "DEPTH_ZERO_SELF_SIGNED_CERT":
    case "SELF_SIGNED_CERT_IN_CHAIN":
    case "UNABLE_TO_VERIFY_LEAF_SIGNATURE":
      return new ApiError(
        502,
        "The broker certificate could not be verified. Check its validity and the CA certificate."
      )
    default:
      return new ApiError(
        502,
        "Broker connection failed. Check the endpoint and transport settings."
      )
  }
}

export async function connectProfile(
  profileId: string,
  auth: ConnectCredentials,
  expected?: { revision: number; attempt?: number }
) {
  if (connections.has(profileId))
    throw new ApiError(409, "This broker already has an active connection")
  const { p, connectionOnly } = withDatabase(
    (sqlite) => ({
      p: getProfile(sqlite, profileId),
      connectionOnly: isWorkspaceProfile(sqlite, profileId),
    }),
    true
  )
  if (
    expected &&
    (p.revision !== expected.revision ||
      (expected.attempt !== undefined && !p.reconnectEnabled))
  ) {
    throw new ApiError(409, "The broker profile changed before connecting")
  }
  cancelRetry(profileId)
  if (connections.size + retries.size >= 10)
    throw new ApiError(429, "The connection limit is 10")
  const options = optionsFor(p, auth)
  if (connectionOnly) {
    options.clean = true
    if (options.properties) options.properties.sessionExpiryInterval = 0
  }
  let wsTls: TLSSocket | undefined
  const wsOptions = {
    followRedirects: false,
    maxPayload: payloadLimit + 65536,
    minVersion: "TLSv1.2",
    finishRequest(request: ClientRequest) {
      request.on("socket", (socket) => {
        if (socket instanceof TLSSocket) wsTls = socket
      })
      request.end()
    },
  } satisfies NonNullable<IClientOptions["wsOptions"]> & {
    followRedirects: boolean
    maxPayload: number
    finishRequest(request: ClientRequest): void
  }
  const client = connect({ ...options, wsOptions })
  const connection: Connection = {
    profileId,
    generationId: randomUUID(),
    connectionOnly,
    sessionId: randomUUID(),
    revision: p.revision,
    state: "connecting",
    client,
    busy: true,
    stopping: false,
  }
  if (!connectionOnly)
    withDatabase((sqlite) =>
      sqlite
        .transaction(() => {
          claimBrokerRuntime(sqlite)
          if (getProfile(sqlite, profileId).revision !== p.revision)
            throw new ApiError(
              409,
              "The broker profile changed before connecting"
            )
          if (
            sqlite
              .prepare(
                "SELECT 1 FROM connection_generations WHERE profile_id=? AND ended_at_ms IS NULL"
              )
              .get(profileId)
          ) {
            throw new ApiError(
              409,
              "An unresolved connection generation exists for this profile"
            )
          }
          sqlite
            .prepare(
              `INSERT INTO connection_generations
      (profile_id,generation_id,revision,transport,mqtt_version,started_at_ms,state)
      VALUES (?,?,?,?,?,?,'connecting')`
            )
            .run(
              profileId,
              connection.generationId,
              p.revision,
              p.transport,
              p.protocol,
              Date.now()
            )
        })
        .immediate()
    )
  connections.set(profileId, connection)
  notifyWorkbench({ profileId })
  const failure: { kind: "unknown" | "transient" | "permanent" } = {
    kind: "unknown",
  }
  let sessionPresent = false
  const handshake = new Promise<void>((resolve, reject) => {
    client.on("disconnect", (packet) => {
      failure.kind = transientCodes.has(packet.reasonCode ?? 0)
        ? "transient"
        : "permanent"
    })
    client.on("error", (error) => {
      const code = "code" in error ? error.code : undefined
      failure.kind =
        (typeof code === "string" || typeof code === "number") &&
        transientCodes.has(code)
          ? "transient"
          : "permanent"
      reject(brokerConnectError(code))
    })
    client.once("close", () => {
      reject(new ApiError(502, "The broker connection closed"))
      try {
        const shouldReconnect =
          !connectionOnly &&
          !connection.stopping &&
          connection.state === "connected" &&
          failure.kind !== "permanent"
        finish(
          connection,
          connection.stopping ? "closed" : "failed",
          connection.stopping ? null : "broker_closed"
        )
        if (shouldReconnect && p.reconnectEnabled)
          scheduleRetry(profileId, p.revision, auth, 1)
      } catch {
        /* The SQL generation remains unresolved if the database is unavailable. */
      }
    })
    client.once("connect", (packet) => {
      try {
        const socket = p.transport === "wss" ? wsTls : client.stream
        let protocol: "1.2" | "1.3" | null = null
        if (p.transport === "wss" || p.transport === "tls") {
          const version =
            socket instanceof TLSSocket && socket.authorized
              ? socket.getProtocol()
              : null
          if (version !== "TLSv1.2" && version !== "TLSv1.3")
            throw new ApiError(502, "Could not verify the TLS connection")
          protocol = version === "TLSv1.2" ? "1.2" : "1.3"
        }
        if (connectionOnly) connection.state = "connected"
        else generationConnected(connection, protocol, packet)
        sessionPresent = packet.sessionPresent
        resolve()
      } catch (error) {
        reject(error)
      }
    })
    client.on("message", (topic, payload, packet) =>
      observe(connection, topic, payload, packet)
    )
    try {
      client.connect()
    } catch {
      reject(new ApiError(502, "Unable to initialize the broker transport"))
    }
  })

  try {
    await deadline(handshake, 9000)
    if (connectionOnly) return connectionStatus(profileId)
    const intents = withDatabase((sqlite) => {
      const desired = readIntents(sqlite, profileId)
      if (!sessionPresent) return desired.filter((intent) => intent.desired)
      const rows = sqlite
        .prepare(
          `SELECT subscription_id AS id,intent_revision AS revision,state
        FROM subscription_effective WHERE profile_id=? AND session_id=?`
        )
        .all(profileId, connection.sessionId) as {
        id: string
        revision: number
        state: string
      }[]
      const acknowledged = new Map(rows.map((row) => [row.id, row]))
      return desired.filter((intent) => {
        const previous = acknowledged.get(intent.id)
        return (
          previous?.revision !== intent.revision ||
          previous.state !== (intent.desired ? "active" : "removed")
        )
      })
    }, true)
    // Restore at most eight filters concurrently so each acknowledgement retains its own intent.
    for (
      let index = 0;
      index < intents.length && client.connected;
      index += 8
    ) {
      await Promise.allSettled(
        intents
          .slice(index, index + 8)
          .map((intent) => applySubscription(connection, intent))
      )
    }
    if (connections.get(profileId) !== connection)
      throw new ApiError(
        502,
        "The broker disconnected during subscription restoration"
      )
    return connectionStatus(profileId)
  } catch (error) {
    try {
      finish(connection, "failed", "connection_failed")
    } finally {
      client.end(true)
    }
    if (
      !connectionOnly &&
      !connection.stopping &&
      connection.state === "connecting" &&
      p.reconnectEnabled &&
      (failure.kind === "transient" ||
        (failure.kind === "unknown" &&
          error instanceof ApiError &&
          error.message.includes("in time")))
    ) {
      scheduleRetry(profileId, p.revision, auth, (expected?.attempt ?? 0) + 1)
    }
    throw error
  } finally {
    connection.busy = false
    notifyWorkbench({ profileId })
  }
}

function readyConnection(profileId: string): Connection {
  const connection = connections.get(profileId)
  if (
    !connection ||
    connection.state !== "connected" ||
    !connection.client.connected ||
    connection.busy ||
    connection.stopping
  )
    throw new ApiError(409, "Broker connection is not ready")
  return connection
}

function live(profileId: string) {
  const connection = readyConnection(profileId)
  if (connection.connectionOnly)
    throw new ApiError(409, "This operation requires a managed broker session")
  return connection
}

function inspectObservation(record: Observation) {
  const payload = inspectPayload(record.preview)
  let tree: PayloadNode | undefined
  if (payload.json && record.size === record.preview.length) {
    try {
      tree = jsonPayloadTree(payload.json, true)
    } catch {
      // Keep the raw preview available when the structured view exceeds its limits.
    }
  }
  return {
    sequence: record.sequence,
    receivedAt: record.receivedAt,
    qos: record.qos,
    retained: record.retained,
    size: record.size,
    truncated: record.size > record.preview.length,
    payload,
    tree,
  }
}

export function workspaceLive(
  profileId: string,
  selectedId?: string,
  sequence?: number,
  bufferAfter?: number
) {
  const connection = connections.get(profileId)
  const connected = connection?.state === "connected"
  const view = connected ? connection.workspaceView : undefined
  const topics = [...(view?.topics.values() ?? [])].reverse()
  const selected = topics.find(({ id }) => id === selectedId)
  const record =
    selected?.recent.find((message) => message.sequence === sequence) ??
    selected
  const previous = selected?.recent[1]
  const previousPayload =
    previous && previous.size === previous.preview.length
      ? inspectPayload(previous.preview)
      : null
  return {
    connected,
    generationId: connected ? connection.generationId : null,
    sequence: view?.sequence ?? 0,
    bufferUsage: Math.min(
      100,
      ((view?.bytes ?? 0) / workspaceBufferBytes) * 100
    ),
    pausedBuffer:
      bufferAfter === undefined
        ? undefined
        : {
            after: bufferAfter,
            percent: Math.min(
              100,
              (topics.reduce(
                (bytes, topic) => bytes + messageSize(topic, bufferAfter),
                0
              ) /
                workspaceBufferBytes) *
                100
            ),
          },
    canStart: connected && !connection.busy && !connection.stopping,
    started: Boolean(view?.started),
    canPublish: connected,
    filters: [...(view?.filters ?? [])],
    topics: topics.map(
      ({ id, topic, receivedAt, messages, sequence, summary, size }) => ({
        id,
        topic,
        receivedAt,
        messages: messages ?? 1,
        sequence: sequence ?? 0,
        summary: size > messageSummaryBytes ? `${summary}…` : summary,
      })
    ),
    selected:
      selected && record
        ? {
            id: selected.id,
            topic: selected.topic,
            latestSequence: selected.sequence,
            ...inspectObservation(record),
            live:
              record === selected ? undefined : inspectObservation(selected),
            previousPayload: previousPayload && {
              text: previousPayload.text ?? previousPayload.hex ?? "",
              json: previousPayload.json,
            },
            recent: selected.recent.map(
              ({ sequence, receivedAt, qos, retained, size, summary }) => ({
                sequence,
                receivedAt,
                qos,
                retained,
                size,
                summary,
              })
            ),
          }
        : null,
  }
}

export async function startWorkspaceLive(profileId: string) {
  if (connections.get(profileId)?.workspaceView?.started) return
  await changeWorkspaceFilters(profileId, ["#", "$SYS/#"], "subscribe")
}

export function livePayload(profileId: string, id: string) {
  const view = connections.get(profileId)?.workspaceView
  const message = [...(view?.topics.values() ?? [])].find(
    (row) => row.id === id
  )
  if (!message) throw new ApiError(404, "Live payload not found")
  if (message.size > message.preview.length)
    throw new ApiError(413, "Payload exceeds the live inspection limit")
  return message.preview
}

export function changeWorkspaceFilter(
  profileId: string,
  filter: string,
  action: "subscribe" | "unsubscribe"
) {
  return changeWorkspaceFilters(profileId, [filter], action)
}

async function changeWorkspaceFilters(
  profileId: string,
  requested: string[],
  action: "subscribe" | "unsubscribe"
) {
  const connection = readyConnection(profileId)
  if (
    requested.some((filter) => filter.startsWith("$share/")) &&
    connection.client.options.protocolVersion !== 5
  )
    throw new ApiError(400, "Shared subscriptions require MQTT 5.0")
  const view = (connection.workspaceView ??= {
    filters: new Set(),
    topics: new Map(),
    bytes: 0,
    started: false,
    sequence: 0,
  })
  view.started = true
  const { filters } = view
  const subscribing = action === "subscribe"
  const pending = requested.filter(
    (filter) => filters.has(filter) !== subscribing
  )
  if (!pending.length) return
  if (subscribing && filters.size + pending.length > 16)
    throw new ApiError(429, "Remove a subscription before adding another")
  connection.busy = true
  try {
    const rejected: string[] = []
    for (const filter of pending) {
      let accepted: boolean
      try {
        if (subscribing) {
          const grants = await deadline(
            connection.client.subscribeAsync(filter, { qos: 0 })
          )
          accepted = !grants.length || grants[0]?.qos === 0
        } else {
          const packet = await deadline(
            connection.client.unsubscribeAsync(filter)
          )
          accepted =
            packet?.cmd === "unsuback" &&
            (!packet.granted?.length ||
              packet.granted.every((code) => code < 128))
        }
      } catch (error) {
        if (
          subscribing &&
          error instanceof ErrorWithSubackPacket &&
          error.packet.granted.length === 1 &&
          typeof error.packet.granted[0] === "number" &&
          error.packet.granted[0] >= 128
        ) {
          rejected.push(filter)
          continue
        }
        await disconnectProfile(profileId)
        throw new ApiError(
          502,
          "The subscription change could not be confirmed. Reconnect the broker to continue."
        )
      }
      if (!accepted) rejected.push(filter)
      else if (subscribing) filters.add(filter)
      else filters.delete(filter)
    }
    if (rejected.length)
      throw new ApiError(
        502,
        `The broker rejected the subscription change for ${rejected.join(", ")}`
      )
  } finally {
    connection.busy = false
    notifyWorkbench({ profileId, liveOnly: true })
  }
}

export async function disconnectProfile(profileId: string) {
  cancelRetry(profileId)
  const connection = connections.get(profileId)
  if (connection) {
    connection.stopping = true
    try {
      await deadline(connection.client.endAsync(false), 2000)
    } catch {
      connection.client.end(true)
    }
    finish(connection, "closed", null)
  } else withDatabase((sqlite) => getProfile(sqlite, profileId), true)
  return connectionStatus(profileId)
}

function readIntents(sqlite: Sqlite, profileId: string) {
  const rows = sqlite
    .prepare(
      `SELECT subscription_id AS id,filter,requested_qos AS qos,revision,desired,
    no_local AS noLocal,retain_as_published AS retainAsPublished,retain_handling AS retainHandling,subscription_identifier AS identifier
    FROM subscription_intents WHERE profile_id=? ORDER BY filter LIMIT 200`
    )
    .all(profileId) as IntentRow[]
  return rows.map((row) => ({
    ...row,
    noLocal: Boolean(row.noLocal),
    retainAsPublished: Boolean(row.retainAsPublished),
    identifier: row.identifier ?? undefined,
  }))
}

export function subscriptions(profileId: string) {
  return withDatabase((sqlite) => {
    getProfile(sqlite, profileId)
    const active = connections.get(profileId)
    return sqlite
      .prepare(
        `SELECT i.subscription_id AS id,i.filter,i.requested_qos AS qos,i.desired,
      coalesce(e.state,'pending') AS state,e.granted_qos AS grantedQos
      FROM subscription_intents i LEFT JOIN subscription_effective e ON e.profile_id=i.profile_id
      AND e.subscription_id=i.subscription_id AND e.session_id=? AND e.intent_revision=i.revision
      WHERE i.profile_id=? ORDER BY filter LIMIT 200`
      )
      .all(active?.sessionId ?? null, profileId)
  }, true)
}

async function applySubscription(connection: Connection, intent: Intent) {
  const { profileId, sessionId, generationId, client } = connection
  const batch = randomUUID()
  withDatabase((sqlite) =>
    sqlite
      .transaction(() => {
        sqlite
          .prepare(
            `INSERT INTO subscription_batches
      (profile_id,batch_id,generation_id,session_id,action,state,created_at_ms) VALUES (?,?,?,?,?,'pending',?)`
          )
          .run(
            profileId,
            batch,
            generationId,
            sessionId,
            intent.desired ? "subscribe" : "unsubscribe",
            Date.now()
          )
        sqlite
          .prepare(
            `INSERT INTO subscription_batch_items
      (profile_id,batch_id,item_no,subscription_id,intent_revision,filter_snapshot,qos_snapshot,options_json,state)
      VALUES (?,?,0,?,?,?,?,?,'pending')`
          )
          .run(
            profileId,
            batch,
            intent.id,
            intent.revision,
            intent.filter,
            intent.qos,
            JSON.stringify(intentOptions(intent))
          )
      })
      .immediate()
  )
  let granted: number | undefined
  let accepted = false
  let timedOut = false
  try {
    if (intent.desired) {
      granted = (
        await deadline(
          client.subscribeAsync(intent.filter, intentOptions(intent))
        )
      )[0]?.qos
      accepted = granted !== undefined && granted <= intent.qos
    } else {
      const packet = await deadline(client.unsubscribeAsync(intent.filter))
      accepted =
        packet?.cmd === "unsuback" &&
        (!packet.granted?.length || packet.granted.every((code) => code < 128))
    }
  } catch {
    timedOut = true
  }
  withDatabase((sqlite) =>
    sqlite
      .transaction(() => {
        sqlite
          .prepare(
            "UPDATE subscription_batch_items SET state=?,granted_qos=? WHERE profile_id=? AND batch_id=?"
          )
          .run(
            accepted ? "accepted" : timedOut ? "unknown" : "rejected",
            accepted ? (granted ?? null) : null,
            profileId,
            batch
          )
        sqlite
          .prepare(
            "UPDATE subscription_batches SET state=? WHERE profile_id=? AND batch_id=?"
          )
          .run(
            accepted ? "completed" : timedOut ? "unknown" : "failed",
            profileId,
            batch
          )
        sqlite
          .prepare(
            `INSERT INTO subscription_effective VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(profile_id,session_id,subscription_id) DO UPDATE SET ack_generation_id=excluded.ack_generation_id,
      intent_revision=excluded.intent_revision,state=excluded.state,granted_qos=excluded.granted_qos,updated_at_ms=excluded.updated_at_ms`
          )
          .run(
            profileId,
            sessionId,
            intent.id,
            generationId,
            intent.revision,
            accepted
              ? intent.desired
                ? "active"
                : "removed"
              : timedOut
                ? "unknown"
                : "rejected",
            accepted ? (granted ?? null) : null,
            Date.now()
          )
      })
      .immediate()
  )
  if (!accepted)
    throw new ApiError(
      502,
      timedOut
        ? "Subscription outcome is unknown"
        : "The broker rejected the subscription change"
    )
}

export async function changeSubscription(
  profileId: string,
  input: Subscribe | string
) {
  const connection = live(profileId)
  if (
    typeof input !== "string" &&
    connection.client.options.protocolVersion !== 5 &&
    (input.noLocal ||
      input.retainAsPublished ||
      input.retainHandling !== 0 ||
      input.identifier !== undefined ||
      input.filter.startsWith("$share/"))
  ) {
    throw new ApiError(400, "These subscription options require MQTT 5.0")
  }
  connection.busy = true
  try {
    const intent = withDatabase((sqlite) =>
      sqlite
        .transaction(() => {
          const intents = readIntents(sqlite, profileId)
          const existing = intents.find((item) =>
            typeof input === "string"
              ? item.id === input
              : item.filter === input.filter
          )
          if (!existing && intents.length >= 200)
            throw new ApiError(409, "Subscription limit reached")
          const desired = Number(typeof input !== "string")
          const values = typeof input === "string" ? existing : input
          if (!values) throw new ApiError(404, "Subscription not found")
          const id = existing?.id ?? randomUUID()
          const revision = (existing?.revision ?? 0) + 1
          const newIntent = { ...values, id, revision, desired }
          sqlite
            .prepare(
              `INSERT INTO subscription_intents
        (profile_id,subscription_id,filter,revision,desired,requested_qos,no_local,retain_as_published,retain_handling,subscription_identifier,updated_at_ms)
        VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(profile_id,filter) DO UPDATE SET revision=excluded.revision,
        desired=excluded.desired,requested_qos=excluded.requested_qos,no_local=excluded.no_local,retain_as_published=excluded.retain_as_published,
        retain_handling=excluded.retain_handling,subscription_identifier=excluded.subscription_identifier,updated_at_ms=excluded.updated_at_ms`
            )
            .run(
              profileId,
              id,
              newIntent.filter,
              revision,
              desired,
              values.qos,
              Number(values.noLocal),
              Number(values.retainAsPublished),
              values.retainHandling,
              values.identifier ?? null,
              Date.now()
            )
          return newIntent
        })
        .immediate()
    )
    await applySubscription(connection, intent)
    return subscriptions(profileId)
  } finally {
    connection.busy = false
  }
}

interface PublishRow {
  id: string
  profile_id: string
  topic: string
  payload: Buffer
  qos: number
  retain: number
  state: string
  properties: string
}

async function publishPacket(
  connection: Connection,
  input: Publish,
  payload: Buffer
) {
  let state = "unknown"
  try {
    const correlationData = input.properties?.correlationData
    const packetProperties = input.properties && {
      ...input.properties,
      correlationData: correlationData
        ? Buffer.from(correlationData, "base64")
        : undefined,
    }
    const result = await deadline(
      connection.client.publishAsync(input.topic, payload, {
        qos: input.qos,
        retain: input.retain,
        properties: packetProperties,
      })
    )
    if (connections.get(connection.profileId) === connection) {
      state =
        result &&
        typeof result === "object" &&
        "reasonCode" in result &&
        Number(result.reasonCode) >= 128
          ? "failed"
          : input.qos === 0
            ? "sent"
            : "acknowledged"
    }
  } catch {
    /* A submission error cannot prove the broker did not receive the publish. */
  }
  return state
}

function publishFromWorkspace(
  connection: Connection,
  input: Publish,
  payload: Buffer,
  properties: string
) {
  const requests = (connection.workspacePublishes ??= new Map())
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([input.topic, input.qos, input.retain, properties]))
    .update("\0")
    .update(payload)
    .digest("hex")
  const previous = requests.get(input.requestId)
  if (previous) {
    if (previous.fingerprint !== fingerprint)
      throw new ApiError(409, "Request ID has already been used")
    return previous.result
  }
  readyConnection(connection.profileId)
  if (connection.client.options.protocolVersion !== 5 && properties !== "{}")
    throw new ApiError(400, "Publish properties require MQTT 5.0")

  // Workspace sends keep only the most recent request fingerprints in memory.
  if (requests.size >= 128) {
    const oldest = requests.keys().next()
    if (!oldest.done) requests.delete(oldest.value)
  }
  const id = randomUUID()
  connection.busy = true
  const result = publishPacket(connection, input, payload)
    .then((state) => ({ id, state }))
    .finally(() => {
      connection.busy = false
    })
  requests.set(input.requestId, { fingerprint, result })
  return result
}

export async function publish(
  profileId: string,
  input: Publish
) {
  const payload = payloadBytes(input)
  const properties = JSON.stringify(input.properties ?? {})
  const active = connections.get(profileId)
  if (active?.connectionOnly)
    return publishFromWorkspace(active, input, payload, properties)
  const previous = withDatabase(
    (sqlite) =>
      sqlite
        .prepare(
          `SELECT operation_id AS id,profile_id,topic,payload,qos,retain,state,properties_json AS properties
    FROM publish_operations WHERE request_id=?`
        )
        .get(input.requestId) as PublishRow | undefined,
    true
  )
  if (previous) {
    if (
      previous.profile_id !== profileId ||
      previous.topic !== input.topic ||
      previous.qos !== input.qos ||
      previous.retain !== Number(input.retain) ||
      previous.properties !== properties ||
      !previous.payload.equals(payload)
    )
      throw new ApiError(409, "Request ID has already been used")
    return { id: previous.id, state: previous.state }
  }
  const connection = live(profileId)
  if (connection.client.options.protocolVersion !== 5 && properties !== "{}") {
    throw new ApiError(400, "Publish properties require MQTT 5.0")
  }
  const id = randomUUID()
  withDatabase((sqlite) =>
    sqlite
      .transaction(() => {
        const pending = sqlite
          .prepare(
            `SELECT count(*) AS count FROM publish_operations WHERE profile_id=?
      AND generation_id=? AND state='submitted'`
          )
          .get(profileId, connection.generationId) as { count: number }
        if (pending.count >= 16)
          throw new ApiError(429, "Broker publish capacity reached")
        const now = Date.now()
        sqlite
          .prepare(
            `INSERT INTO publish_operations
      (profile_id,operation_id,request_id,generation_id,profile_revision,topic,payload,qos,retain,properties_json,state,created_at_ms,updated_at_ms)
      VALUES (?,?,?,?,?,?,?,?,?,?,'reserved',?,?)`
          )
          .run(
            profileId,
            id,
            input.requestId,
            connection.generationId,
            connection.revision,
            input.topic,
            payload,
            input.qos,
            Number(input.retain),
            properties,
            now,
            now
          )
        sqlite
          .prepare(
            "UPDATE publish_operations SET state='submitted' WHERE profile_id=? AND operation_id=?"
          )
          .run(profileId, id)
      })
      .immediate()
  )
  const state = await publishPacket(connection, input, payload)
  withDatabase((sqlite) =>
    sqlite
      .prepare(
        `UPDATE publish_operations SET state=?,updated_at_ms=? WHERE
    profile_id=? AND operation_id=? AND state='submitted'`
      )
      .run(state, Date.now(), profileId, id)
  )
  return { id, state }
}
