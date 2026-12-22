import { readShortcuts, shortcutInput, writeShortcuts } from "./shortcuts.ts"
import { redactedDiagnostics } from "./diagnostics.ts"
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
import {
  comparePayloads,
  formats,
  structuredPayload,
} from "./structured-payload.ts"
import { Hono, type Context } from "hono"
import { z } from "zod"
import {
  archiveProfile,
  duplicateProfile,
  exportProfile,
  profileBackup,
  getProfile,
  listProfiles,
  publicProfile,
  saveProfile,
  withDatabase,
} from "./profiles.ts"
import {
  changeSubscription,
  connectProfile,
  connectionStatus,
  disconnectProfile,
  publish,
  streamProfile,
  subscriptions,
} from "./broker.ts"
import {
  clearHistory,
  history,
  inspectPayload,
  message,
  pin,
  setTopicPin,
  topicActivity,
  topicBranch,
  topicPins,
  topics,
} from "./history.ts"
import {
  ApiError,
  credentials,
  filter,
  historyQuery,
  id,
  parse,
  profile,
  publication,
  subscription,
  topic,
} from "./input.ts"
import { extractJson, extractJsonPath } from "./json-view.ts"
import { applyPreset, presetInput, presets, savePreset } from "./presets.ts"
import { retention, retentionInput, updateRetention } from "./retention.ts"
import {
  preferenceInput,
  preferences,
  saveSearch,
  saveTemplate,
  saveWorkspace,
  searchInput,
  searches,
  setPreferences,
  template,
  templateInput,
  templates,
  workspace,
  workspaceInput,
  workspaces,
} from "./preferences.ts"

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
})

export const workbenchRoutes = routes
  .get("/profiles", (c) =>
    c.json({
      records: listProfiles().map((p) => ({
        ...p,
        connection: connectionStatus(p.id),
      })),
    })
  )
  .post("/profiles", async (c) =>
    c.json(saveProfile(await body(c, profile)), 201)
  )
  .post("/profiles/import", async (c) => {
    const { profile } = await body(c, profileBackup)
    return c.json(saveProfile({ ...profile, clientId: undefined }), 201)
  })
  .get("/profiles/:profileId/backup", (c) => {
    c.header("Content-Disposition", 'attachment; filename="unimq-profile.json"')
    return c.json(exportProfile(profileId(c)))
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
    const { revision, ...input } = await body(
      c,
      profile.extend({ revision: z.number().int().positive() })
    )
    return c.json(saveProfile(input, { id: profileId(c), revision }))
  })
  .delete("/profiles/:profileId", (c) => {
    archiveProfile(profileId(c))
    return c.body(null, 204)
  })
  .post("/profiles/:profileId/connect", async (c) =>
    c.json(await connectProfile(profileId(c), await body(c, credentials)))
  )
  .delete("/profiles/:profileId/connection", async (c) =>
    c.json(await disconnectProfile(profileId(c)))
  )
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
  .get("/profiles/:profileId/topics", (c) => {
    const { parent, after } = parse(
      z.strictObject({
        parent: z.string().max(65535).optional(),
        after: z.string().max(65535).optional(),
      }),
      c.req.query()
    )
    return c.json(topics(profileId(c), parent ?? null, after))
  })
  .get("/profiles/:profileId/topic-pins", (c) =>
    c.json({ records: topicPins(profileId(c)) })
  )
  .put("/profiles/:profileId/topic-pins", async (c) => {
    const { path, kind, enabled } = await body(
      c,
      z.strictObject({
        path: topic,
        kind: z.enum(["pin", "favorite"]),
        enabled: z.boolean(),
      })
    )
    setTopicPin(profileId(c), path, kind, enabled)
    return c.body(null, 204)
  })
  .get("/profiles/:profileId/topics/branch", (c) => {
    const { path, payloads } = parse(
      z.strictObject({
        path: z.union([topic, z.literal("")]),
        payloads: z.enum(["true", "false"]).optional(),
      }),
      c.req.query()
    )
    const records = topicBranch(profileId(c), path, payloads === "true")
    return c.json({ version: 1, profileId: profileId(c), path, records })
  })
  .get("/profiles/:profileId/topics/activity", (c) => {
    const { path } = parse(z.strictObject({ path: topic }), c.req.query())
    return c.json(topicActivity(profileId(c), path))
  })
  .get("/profiles/:profileId/history", (c) =>
    c.json(history(profileId(c), parse(historyQuery, c.req.query())))
  )
  .delete("/profiles/:profileId/history", (c) => {
    const { path } = parse(
      z.strictObject({ path: topic.optional() }),
      c.req.query()
    )
    return c.json({ removed: clearHistory(profileId(c), path) })
  })
  .get("/profiles/:profileId/retention", (c) => c.json(retention(profileId(c))))
  .put("/profiles/:profileId/retention", async (c) =>
    c.json(updateRetention(profileId(c), await body(c, retentionInput)))
  )
  .get("/profiles/:profileId/history/:messageId", (c) => {
    const { payload, ...details } = message(
      profileId(c),
      parameter(c, "messageId")
    )
    return c.json({ ...details, payload: inspectPayload(payload) })
  })
  .get("/profiles/:profileId/history/:messageId/structured", (c) => {
    const { format } = parse(
      z.strictObject({ format: z.enum(formats) }),
      c.req.query()
    )
    return c.json(
      structuredPayload(
        message(profileId(c), parameter(c, "messageId")).payload,
        format
      )
    )
  })
  .get("/profiles/:profileId/history/:messageId/compare", (c) => {
    const key = profileId(c)
    const { other } = parse(z.strictObject({ other: id }), c.req.query())
    return c.json(
      comparePayloads(
        message(key, parameter(c, "messageId")).payload,
        message(key, other).payload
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
  .get("/profiles/:profileId/history/:messageId/schema", (c) =>
    c.json(inferSchema(profileId(c), parameter(c, "messageId")))
  )
  .post("/profiles/:profileId/history/:messageId/schema", async (c) => {
    const { name } = await body(c, inferredSchemaInput)
    const key = profileId(c)
    const { schema } = inferSchema(key, parameter(c, "messageId"))
    return c.json(
      savePayloadSchema(key, name, JSON.stringify(schema), "inferred"),
      201
    )
  })
  .post("/profiles/:profileId/history/:messageId/validate", async (c) => {
    const { schemaId } = await body(c, validateSchemaInput)
    return c.json(
      validatePayload(profileId(c), parameter(c, "messageId"), schemaId)
    )
  })
  .get("/profiles/:profileId/history/:messageId/raw", (c) => {
    const { payload } = message(profileId(c), parameter(c, "messageId"))
    c.header("Content-Type", "application/octet-stream")
    c.header("Content-Disposition", 'attachment; filename="unimq-payload.bin"')
    return c.body(new Uint8Array(payload))
  })
  .get("/profiles/:profileId/history/:messageId/value", (c) => {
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
    const raw = message(profileId(c), parameter(c, "messageId")).payload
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
  .put("/profiles/:profileId/history/:messageId/pin", (c) => {
    pin(profileId(c), parameter(c, "messageId"), true)
    return c.body(null, 204)
  })
  .delete("/profiles/:profileId/history/:messageId/pin", (c) => {
    pin(profileId(c), parameter(c, "messageId"), false)
    return c.body(null, 204)
  })
  .post("/profiles/:profileId/history/:messageId/replay", async (c) => {
    const key = profileId(c)
    const original = message(key, parameter(c, "messageId"))
    const { requestId } = await body(c, publication.pick({ requestId: true }))
    return c.json(
      await publish(
        key,
        {
          requestId,
          topic: original.topic,
          payload: original.payload.toString("base64"),
          encoding: "base64",
          qos: original.qos,
          retain: Boolean(original.retained),
          properties: original.properties,
        },
        original.observedAt
      ),
      202
    )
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
  .get("/profiles/:profileId/searches", (c) =>
    c.json({ records: searches(profileId(c)) })
  )
  .post("/profiles/:profileId/searches", async (c) =>
    c.json(saveSearch(profileId(c), await body(c, searchInput)), 201)
  )
  .get("/profiles/:profileId/export", (c) => {
    const key = profileId(c)
    const { format, ...query } = parse(
      historyQuery.extend({
        format: z.enum(["json", "ndjson", "csv"]).default("ndjson"),
      }),
      c.req.query()
    )
    const { records, nextBefore } = history(key, query)
    if (records.reduce((total, row) => total + row.bytes, 0) > 16 * 1024 * 1024)
      throw new ApiError(413, "Reduce the export scope or page size")
    const payloads = records.map((record) => ({
      ...record,
      base64: message(key, record.id).payload.toString("base64"),
    }))
    let content: string
    const mime = {
      json: "application/json",
      ndjson: "application/x-ndjson",
      csv: "text/csv",
    }
    if (format === "csv") {
      const cell = (value: string | number | boolean) => {
        const text = String(value)
        const safe =
          typeof value === "string" && /^[\s]*[=+@-]|^[\t\r\n]/.test(text)
            ? "'" + text
            : text
        return '"' + safe.replaceAll('"', '""') + '"'
      }
      const fields = [
        "id",
        "topic",
        "topicBase64",
        "observedAt",
        "direction",
        "qos",
        "retained",
        "bytes",
        "payloadBase64",
      ]
      content =
        [
          fields.join(","),
          ...payloads.map((row) =>
            [
              row.id,
              row.topic,
              Buffer.from(row.topic).toString("base64"),
              row.observedAt,
              row.direction,
              row.qos,
              row.retained,
              row.bytes,
              row.base64,
            ]
              .map(cell)
              .join(",")
          ),
        ].join("\r\n") + "\r\n"
    } else {
      content =
        format === "json"
          ? JSON.stringify(payloads)
          : payloads.map((row) => JSON.stringify(row) + "\n").join("")
    }
    if (nextBefore !== null) c.header("X-UniMQ-Next-Before", String(nextBefore))
    c.header("Content-Disposition", `attachment; filename="unimq.${format}"`)
    c.header("Content-Type", mime[format] + "; charset=utf-8")
    return c.body(content)
  })
  .get("/profiles/:profileId/stream", (c) => {
    const query = parse(
      z.strictObject({ filter: filter.default("#") }),
      c.req.query()
    )
    const readable = streamProfile(profileId(c), query.filter, c.req.raw.signal)
    c.header("Content-Type", "application/x-ndjson; charset=utf-8")
    c.header("Content-Disposition", 'attachment; filename="unimq-live.ndjson"')
    return c.body(readable)
  })
  .get("/workspaces", (c) => c.json({ records: workspaces() }))
  .post("/workspaces", async (c) =>
    c.json(saveWorkspace(await body(c, workspaceInput)), 201)
  )
  .get("/workspaces/:workspaceId", (c) =>
    c.json(workspace(parameter(c, "workspaceId")))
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
  .get("/diagnostics/report", (c) => {
    if (c.req.query("download") === "true")
      c.header(
        "Content-Disposition",
        'attachment; filename="unimq-diagnostics.json"'
      )
    return c.json(redactedDiagnostics())
  })
  .get("/diagnostics", (c) =>
    c.json(
      withDatabase(
        (db) => ({
          connections: listProfiles().map((p) => ({
            id: p.id,
            name: p.name,
            ...connectionStatus(p.id),
          })),
          recent: db
            .prepare(
              `SELECT profile_id AS profileId,state,reason_code AS reason,started_at_ms AS startedAt,ended_at_ms AS endedAt
      FROM connection_generations ORDER BY started_at_ms DESC LIMIT 100`
            )
            .all(),
          gaps: db
            .prepare(
              `SELECT profile_id AS profileId,reason_code AS reason,known_count AS count,from_ms AS observedAt
      FROM history_gaps ORDER BY gap_id DESC LIMIT 100`
            )
            .all(),
          gates: db
            .prepare(
              "SELECT feature_key AS key,enabled FROM feature_gates ORDER BY feature_key"
            )
            .all(),
        }),
        true
      )
    )
  )
