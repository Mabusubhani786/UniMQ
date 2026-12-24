import { readShortcuts, shortcutInput, writeShortcuts } from "./shortcuts.ts"
import {
  embeddedBrokerInput,
  embeddedStatus,
  startEmbeddedBroker,
  stopEmbeddedBroker,
} from "./embedded-broker.ts"
import {
  cancelScheduled,
  schedulePublish,
  scheduledInput,
  scheduledState,
  setSchedulerEnabled,
  startScheduler,
} from "./scheduler.ts"
import {
  acknowledgeQueueHead,
  createQueue,
  queueHead,
  queueInput,
  routingState,
  ruleInput,
  saveRule,
  setRoutingEnabled,
} from "./routing.ts"
import {
  inferSchema,
  inferredSchemaInput,
  listSchemas,
  readPayloadSchema,
  savePayloadSchema,
  schemaInput,
  validatePayload,
  validateSchemaInput,
} from "./payload-schema.ts"
import { formats, structuredPayload } from "./structured-payload.ts"
import { startLiveExport, stopLiveExport } from "./live-export.ts"
import { notifyWorkbench, workbenchEvents } from "./updates.ts"
import { Hono, type Context } from "hono"
import { z } from "zod"
import {
  archiveProfile,
  duplicateProfile,
  profileBackup,
  getProfile,
  listProfiles,
  publicProfile,
  saveProfile,
  withDatabase,
} from "./profiles.ts"
import {
  changeSubscription,
  changeWorkspaceFilter,
  connectProfile,
  connectionStatus,
  disconnectProfile,
  publish,
  startWorkspaceLive,
  subscriptions,
  workspaceLive,
  livePayload,
} from "./broker.ts"
import {
  ApiError,
  credentials,
  filter,
  id,
  parse,
  profile,
  publication,
  subscription,
} from "./input.ts"
import { inspectPayload } from "./payload.ts"
import { extractJson, extractJsonPath } from "./json-view.ts"
import { applyPreset, presetInput, presets, savePreset } from "./presets.ts"
import {
  activeWorkspace,
  openWorkspace,
  preferenceInput,
  preferences,
  saveTemplate,
  saveWorkspace,
  setPreferences,
  template,
  templateInput,
  templates,
  workspace,
  workspaceInput,
  workspaces,
} from "./preferences.ts"

const profileWithPassword = profile.extend({
  password: credentials.shape.password,
})

const maxBodySize = 9 * 1024 * 1024
const loopback = new Set(["localhost", "127.0.0.1", "[::1]"])
let windowStarted = 0
let writes = 0

async function body<T>(c: Context, schema: z.ZodType<T>) {
  if (
    c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase() !==
    "application/json"
  )
    throw new ApiError(400, "Expected application/json")
  const reader = c.req.raw.body?.getReader()
  if (!reader) throw new ApiError(400, "Expected a JSON request body")
  let length = 0
  const chunks: Uint8Array[] = []
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > maxBodySize) {
        void reader.cancel().catch(() => {})
        throw new ApiError(413, "Request body is too large")
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  let decoded: unknown
  try {
    decoded = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        Buffer.concat(chunks, length)
      )
    )
  } catch {
    throw new ApiError(400, "Invalid JSON request body")
  }
  return parse(schema, decoded)
}

function parameter(c: Context, name: string) {
  return parse(id, c.req.param(name))
}

function profileId(c: Context) {
  return parameter(c, "profileId")
}

const liveQuery = z.object({
  selected: id.optional(),
  message: z.coerce.number().int().positive().optional(),
  bufferAfter: z.coerce.number().int().nonnegative().optional(),
})

const routes = new Hono()
routes.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store")
  c.header("X-Content-Type-Options", "nosniff")
  const url = new URL(c.req.url)
  const host = c.req.header("host") ?? url.host
  const origin = c.req.header("origin")
  const site = c.req.header("sec-fetch-site")
  const loopbackHost =
    /^(localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/i.test(host)
  if (
    !loopbackHost ||
    !loopback.has(url.hostname) ||
    (site && site !== "same-origin" && site !== "none") ||
    (origin && origin !== `${url.protocol}//${host}`)
  )
    throw new ApiError(
      403,
      "The workbench API accepts local same-origin requests"
    )
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const now = Date.now()
    if (now - windowStarted >= 10000) {
      windowStarted = now
      writes = 0
    }
    if (++writes > 120) {
      c.header(
        "Retry-After",
        String(Math.max(1, Math.ceil((windowStarted + 10000 - now) / 1000)))
      )
      throw new ApiError(429, "Too many workbench changes. Retry shortly.")
    }
  }
  await next()
  if (
    c.res.ok &&
    ["POST", "PUT", "DELETE"].includes(c.req.method) &&
    /\/(?:workspaces(?:\/[^/]+(?:\/open)?)?|profiles(?:\/(?:[^/]+|[^/]+\/duplicate))?)$/.test(
      url.pathname
    )
  )
    notifyWorkbench()
})

export const workbenchRoutes = routes
  .get("/events", (c) =>
    workbenchEvents(
      c.req.raw.signal,
      ({ liveOnly }) => !liveOnly,
      () => true
    )
  )
  .get("/embedded-broker", (c) => c.json(embeddedStatus()))
  .post("/embedded-broker", async (c) => {
    await startEmbeddedBroker(await body(c, embeddedBrokerInput))
    return c.json(embeddedStatus(), 201)
  })
  .delete("/embedded-broker", async (c) => c.json(await stopEmbeddedBroker()))
  .get("/scheduler", (c) => c.json(scheduledState()))
  .put("/scheduler", async (c) => {
    const { enabled } = await body(c, z.strictObject({ enabled: z.boolean() }))
    return c.json(setSchedulerEnabled(enabled))
  })
  .post("/scheduler/jobs", async (c) =>
    c.json(schedulePublish(await body(c, scheduledInput)), 201)
  )
  .delete("/scheduler/jobs/:jobId", (c) => {
    cancelScheduled(parameter(c, "jobId"))
    return c.body(null, 204)
  })
  .get("/routing", (c) => c.json(routingState()))
  .put("/routing", async (c) => {
    const { enabled } = await body(c, z.strictObject({ enabled: z.boolean() }))
    return c.json(setRoutingEnabled(enabled))
  })
  .post("/routing/queues", async (c) =>
    c.json(createQueue(await body(c, queueInput)), 201)
  )
  .get("/routing/queues/:queueId/head", (c) =>
    c.json(queueHead(parameter(c, "queueId")))
  )
  .delete("/routing/queues/:queueId/head/:entryId", (c) => {
    acknowledgeQueueHead(parameter(c, "queueId"), parameter(c, "entryId"))
    return c.body(null, 204)
  })
  .post("/routing/rules", async (c) =>
    c.json(saveRule(await body(c, ruleInput)), 201)
  )
  .put("/routing/rules/:ruleId", async (c) => {
    const { revision, ...input } = await body(
      c,
      ruleInput.extend({ revision: z.number().int().positive() })
    )
    return c.json(saveRule(input, { id: parameter(c, "ruleId"), revision }))
  })
  .get("/profiles", (c) =>
    c.json({
      records: listProfiles().map((p) => ({
        ...p,
        connection: connectionStatus(p.id),
      })),
    })
  )
  .post("/profiles", async (c) => {
    const { workspaceId, password, ...endpoint } = await body(
      c,
      profileWithPassword.extend({ workspaceId: id.optional() })
    )
    return c.json(saveProfile(endpoint, undefined, workspaceId, password), 201)
  })
  .post("/profiles/save-connect", async (c) => {
    const input = await body(
      c,
      z.strictObject({
        profile,
        credentials,
        rememberPassword: z.boolean().optional(),
        workspaceId: id.optional(),
        target: z
          .strictObject({ id, revision: z.number().int().positive() })
          .optional(),
      })
    )
    if (
      input.target &&
      connectionStatus(input.target.id).state !== "disconnected"
    )
      throw new ApiError(
        409,
        "Disconnect the broker before editing its profile"
      )
    const saved = saveProfile(
      input.profile,
      input.target,
      input.workspaceId,
      input.rememberPassword ? input.credentials.password : undefined
    )
    try {
      const connection = await connectProfile(saved.id, input.credentials, {
        revision: saved.revision,
      })
      try {
        if (connection.generationId) startScheduler()
      } catch {
        /* The broker connection has already succeeded. */
      }
      return c.json(
        { profile: saved, connection, error: null },
        input.target ? 200 : 201
      )
    } catch (error) {
      return c.json(
        {
          profile: saved,
          connection: connectionStatus(saved.id),
          error:
            error instanceof ApiError
              ? error.message
              : "The broker connection failed",
        },
        input.target ? 200 : 201
      )
    }
  })
  .post("/profiles/import", async (c) => {
    const { profile } = await body(c, profileBackup)
    return c.json(saveProfile({ ...profile, clientId: undefined }), 201)
  })
  .post("/profiles/:profileId/duplicate", (c) =>
    c.json(duplicateProfile(profileId(c)), 201)
  )
  .get("/profiles/:profileId", (c) => {
    const key = profileId(c)
    return c.json({
      ...withDatabase((db) => publicProfile(getProfile(db, key)), true),
      connection: connectionStatus(key),
    })
  })
  .put("/profiles/:profileId", async (c) => {
    if (connectionStatus(profileId(c)).state !== "disconnected")
      throw new ApiError(
        409,
        "Disconnect the broker before editing its profile"
      )
    const { revision, password, ...input } = await body(
      c,
      profileWithPassword.extend({ revision: z.number().int().positive() })
    )
    return c.json(
      saveProfile(input, { id: profileId(c), revision }, undefined, password)
    )
  })
  .delete("/profiles/:profileId", (c) => {
    if (connectionStatus(profileId(c)).state !== "disconnected")
      throw new ApiError(
        409,
        "Disconnect the broker before archiving its profile"
      )
    archiveProfile(profileId(c))
    return c.body(null, 204)
  })
  .post("/profiles/:profileId/connect", async (c) => {
    const key = profileId(c)
    const { rememberPassword, ...auth } = await body(
      c,
      credentials.safeExtend({ rememberPassword: z.boolean().optional() })
    )
    let revision: number | undefined
    if (rememberPassword && auth.password !== undefined) {
      if (connectionStatus(key).state !== "disconnected")
        throw new ApiError(409, "Disconnect before changing the saved password")
      const current = withDatabase(
        (db) => publicProfile(getProfile(db, key)),
        true
      )
      const saved = saveProfile(
        {
          name: current.name,
          host: current.host,
          port: current.port,
          transport: current.transport,
          protocol: current.protocol,
          websocketPath: current.websocketPath ?? undefined,
          clientId: current.clientId,
          username: current.username ?? undefined,
          reconnect: current.reconnect,
          persistentSession: current.persistentSession,
        },
        { id: key, revision: current.revision },
        undefined,
        auth.password
      )
      revision = saved.revision
    }
    const result = await connectProfile(
      key,
      auth,
      revision === undefined ? undefined : { revision }
    )
    try {
      if (result.generationId) startScheduler()
    } catch {
      /* The broker connection has already succeeded. */
    }
    return c.json(result)
  })
  .delete("/profiles/:profileId/connection", async (c) =>
    c.json(await disconnectProfile(profileId(c)))
  )
  .get("/profiles/:profileId/live", (c) => {
    const { selected, message, bufferAfter } = parse(liveQuery, c.req.query())
    return c.json(workspaceLive(profileId(c), selected, message, bufferAfter))
  })
  .get("/profiles/:profileId/live/events", (c) => {
    const key = profileId(c)
    const { selected, message, bufferAfter } = parse(liveQuery, c.req.query())
    withDatabase((db) => getProfile(db, key), true)
    return workbenchEvents(
      c.req.raw.signal,
      ({ profileId }) => profileId === key,
      () => workspaceLive(key, selected, message, bufferAfter)
    )
  })
  .post("/profiles/:profileId/live/exports/:exportId", (c) => {
    const key = profileId(c)
    const exportId = parse(z.uuid(), c.req.param("exportId"))
    if (connectionStatus(key).state !== "connected")
      throw new ApiError(
        409,
        "Connect the broker before exporting live messages"
      )
    return startLiveExport(key, exportId, c.req.raw.signal)
  })
  .delete("/profiles/:profileId/live/exports/:exportId", (c) => {
    stopLiveExport(profileId(c), parse(z.uuid(), c.req.param("exportId")))
    return c.body(null, 204)
  })
  .post("/profiles/:profileId/live/start", async (c) => {
    await startWorkspaceLive(profileId(c))
    return c.body(null, 204)
  })
  .post("/profiles/:profileId/live", async (c) => {
    const input = await body(
      c,
      z.strictObject({
        filter,
        action: z.enum(["subscribe", "unsubscribe"]),
      })
    )
    await changeWorkspaceFilter(profileId(c), input.filter, input.action)
    return c.body(null, 204)
  })
  .get("/profiles/:profileId/subscriptions", (c) =>
    c.json({ records: subscriptions(profileId(c)) })
  )
  .post("/profiles/:profileId/subscriptions", async (c) =>
    c.json(
      {
        records: await changeSubscription(
          profileId(c),
          await body(c, subscription)
        ),
      },
      201
    )
  )
  .delete("/profiles/:profileId/subscriptions/:subscriptionId", async (c) =>
    c.json({
      records: await changeSubscription(
        profileId(c),
        parameter(c, "subscriptionId")
      ),
    })
  )
  .get("/profiles/:profileId/subscription-presets", (c) =>
    c.json({ records: presets(profileId(c)) })
  )
  .post("/profiles/:profileId/subscription-presets", async (c) =>
    c.json(savePreset(profileId(c), await body(c, presetInput)), 201)
  )
  .post(
    "/profiles/:profileId/subscription-presets/:presetId/apply",
    async (c) =>
      c.json({
        records: await applyPreset(profileId(c), parameter(c, "presetId")),
      })
  )
  .post("/profiles/:profileId/publishes", async (c) =>
    c.json(await publish(profileId(c), await body(c, publication)), 202)
  )
  .get("/profiles/:profileId/live/payloads/:messageId/structured", (c) => {
    const { format } = parse(
      z.strictObject({ format: z.enum(formats) }),
      c.req.query()
    )
    return c.json(
      structuredPayload(
        livePayload(profileId(c), parameter(c, "messageId")),
        format
      )
    )
  })
  .get("/profiles/:profileId/schemas", (c) =>
    c.json({ records: listSchemas(profileId(c)) })
  )
  .post("/profiles/:profileId/schemas", async (c) => {
    const input = await body(c, schemaInput)
    return c.json(
      savePayloadSchema(profileId(c), input.name, input.schema, "user"),
      201
    )
  })
  .get("/profiles/:profileId/schemas/:schemaId", (c) =>
    c.json(readPayloadSchema(profileId(c), parameter(c, "schemaId")))
  )
  .get("/profiles/:profileId/live/payloads/:messageId/schema", (c) =>
    c.json(inferSchema(profileId(c), parameter(c, "messageId")))
  )
  .post("/profiles/:profileId/live/payloads/:messageId/schema", async (c) => {
    const { name } = await body(c, inferredSchemaInput)
    const key = profileId(c)
    const { schema } = inferSchema(key, parameter(c, "messageId"))
    return c.json(
      savePayloadSchema(key, name, JSON.stringify(schema), "inferred"),
      201
    )
  })
  .post("/profiles/:profileId/live/payloads/:messageId/validate", async (c) => {
    const { schemaId } = await body(c, validateSchemaInput)
    return c.json(
      validatePayload(profileId(c), parameter(c, "messageId"), schemaId)
    )
  })
  .get("/profiles/:profileId/live/payloads/:messageId/value", (c) => {
    const { pointer, path } = parse(
      z
        .strictObject({
          pointer: z.string().max(4096).optional(),
          path: z.string().max(4096).optional(),
        })
        .refine(
          (query) => query.pointer === undefined || query.path === undefined
        ),
      c.req.query()
    )
    const raw = livePayload(profileId(c), parameter(c, "messageId"))
    if (raw.length > 65536)
      throw new ApiError(413, "Structured views support up to 64 KiB")
    const payload = inspectPayload(raw)
    if (payload.text === null)
      throw new ApiError(400, "Payload is not UTF-8 text")
    if (path !== undefined)
      return c.json({
        path,
        value: `[${extractJsonPath(payload.text, path).join(",")}]`,
      })
    return c.json({
      pointer: pointer ?? "",
      value: extractJson(payload.text, pointer ?? ""),
    })
  })
  .get("/profiles/:profileId/templates", (c) =>
    c.json({ records: templates(profileId(c)) })
  )
  .get("/profiles/:profileId/templates/:templateId", (c) =>
    c.json(template(profileId(c), parameter(c, "templateId")))
  )
  .post("/profiles/:profileId/templates", async (c) =>
    c.json(saveTemplate(profileId(c), await body(c, templateInput)), 201)
  )
  .get("/workspaces", (c) =>
    c.json({ records: workspaces(), active: activeWorkspace() })
  )
  .post("/workspaces", async (c) =>
    c.json(saveWorkspace(await body(c, workspaceInput)), 201)
  )
  .get("/workspaces/:workspaceId", (c) =>
    c.json(workspace(parameter(c, "workspaceId")))
  )
  .post("/workspaces/:workspaceId/open", (c) =>
    c.json(openWorkspace(parameter(c, "workspaceId")))
  )
  .put("/workspaces/:workspaceId", async (c) =>
    c.json(
      saveWorkspace(await body(c, workspaceInput), parameter(c, "workspaceId"))
    )
  )
  .get("/settings/shortcuts", (c) => c.json(readShortcuts()))
  .put("/settings/shortcuts", async (c) =>
    c.json(writeShortcuts(await body(c, shortcutInput)))
  )
  .get("/settings", (c) => c.json(preferences()))
  .put("/settings", async (c) =>
    c.json(setPreferences(await body(c, preferenceInput)))
  )
