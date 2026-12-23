import { randomUUID } from "node:crypto"
import { z } from "zod"
import { livePayload } from "./broker.ts"
import { ApiError, id, parse } from "./input.ts"
import { jsonView } from "./json-view.ts"
import { getProfile, withDatabase } from "./profiles.ts"

type Schema =
  | { type: "string" | "number" | "boolean" | "null" }
  | { type: "array"; items?: Schema }
  | { type: "object"; properties: Record<string, Schema>; required?: string[] }

const dialect = "unimq-json-shape-v1"
const schemaType: z.ZodType<Schema> = z.lazy(() =>
  z.union([
    z.strictObject({ type: z.enum(["string", "number", "boolean", "null"]) }),
    z.strictObject({ type: z.literal("array"), items: schemaType.optional() }),
    z.strictObject({
      type: z.literal("object"),
      properties: z.record(z.string(), schemaType),
      required: z.array(z.string()).optional(),
    }),
  ])
)

export const schemaInput = z.strictObject({
  name: z.string().trim().min(1).max(256),
  schema: z.string().max(65536),
})
export const inferredSchemaInput = schemaInput.pick({ name: true })
export const validateSchemaInput = z.strictObject({ schemaId: id })

function payloadJson(profileId: string, messageId: string) {
  const payload = livePayload(profileId, messageId)
  if (payload.length > 65536)
    throw new ApiError(413, "JSON schema operations support up to 64 KiB")
  let text: string
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(payload)
  } catch {
    throw new ApiError(400, "Payload is not valid UTF-8")
  }
  const tree = jsonView(text)
  function checkUnique(node: typeof tree) {
    const keys = new Set<string>()
    for (const { key, value } of node.children ?? []) {
      if (keys.has(key))
        throw new ApiError(
          400,
          "JSON schema operations require unique object properties"
        )
      keys.add(key)
      checkUnique(value)
    }
  }
  checkUnique(tree)
  return JSON.parse(text) as unknown
}

function kind(value: unknown): Schema["type"] {
  if (value === null) return "null"
  if (Array.isArray(value)) return "array"
  const type = typeof value
  if (
    type === "object" ||
    type === "string" ||
    type === "boolean" ||
    type === "number"
  )
    return type
  throw new ApiError(400, "Expected a JSON value")
}

function infer(value: unknown): Schema {
  const type = kind(value)
  if (type === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
    return {
      type,
      properties: Object.fromEntries(
        entries.map(([key, item]) => [key, infer(item)])
      ),
      required: entries.map(([key]) => key),
    }
  }
  // A single sample does not establish a uniform type for every array element.
  return { type }
}

export function inferSchema(profileId: string, messageId: string) {
  return { dialect, schema: infer(payloadJson(profileId, messageId)) }
}

export function listSchemas(profileId: string) {
  return withDatabase((db) => {
    getProfile(db, profileId)
    return db
      .prepare(
        `SELECT schema_id AS id,name,dialect,origin,revision FROM payload_schemas
      WHERE profile_id=? AND dialect=? ORDER BY name,schema_id LIMIT 100`
      )
      .all(profileId, dialect) as {
      id: string
      name: string
      dialect: string
      origin: string
      revision: number
    }[]
  }, true)
}

export function readPayloadSchema(profileId: string, schemaId: string) {
  return withDatabase((db) => {
    const row = db
      .prepare(
        `SELECT schema_id AS id,name,dialect,origin,revision,schema_json AS source
      FROM payload_schemas WHERE profile_id=? AND schema_id=? AND dialect=?`
      )
      .get(profileId, schemaId, dialect) as
      | {
          id: string
          name: string
          dialect: string
          origin: string
          revision: number
          source: string
        }
      | undefined
    if (!row) throw new ApiError(404, "Payload schema not found")
    const { source, ...metadata } = row
    return { ...metadata, schema: decodeSchema(source) }
  }, true)
}

function decodeSchema(source: string) {
  // This also bounds depth and node count before recursive validation.
  jsonView(source)
  return parse(schemaType, JSON.parse(source))
}

export function savePayloadSchema(
  profileId: string,
  name: string,
  source: string,
  origin: "user" | "inferred"
) {
  const schema = decodeSchema(source)
  const schemaId = randomUUID()
  withDatabase((db) => {
    getProfile(db, profileId)
    db.prepare(
      `INSERT INTO payload_schemas(profile_id,schema_id,name,dialect,schema_json,origin)
      VALUES (?,?,?,?,?,?)`
    ).run(profileId, schemaId, name, dialect, JSON.stringify(schema), origin)
  })
  return { id: schemaId, name, dialect, schema, origin, revision: 1 }
}

export function validatePayload(
  profileId: string,
  messageId: string,
  schemaId: string
) {
  const { schema } = readPayloadSchema(profileId, schemaId)
  const value = payloadJson(profileId, messageId)
  const errors: { pointer: string; expected: string }[] = []
  function compare(current: unknown, shape: Schema, pointer: string) {
    if (errors.length >= 50) return
    if (kind(current) !== shape.type) {
      errors.push({ pointer, expected: shape.type })
      return
    }
    if (shape.type === "array" && shape.items) {
      const items = shape.items
      const entries = current as unknown[]
      entries.forEach((item, index) =>
        compare(item, items, pointer + "/" + index)
      )
    }
    if (shape.type !== "object") return
    const object = current as Record<string, unknown>
    function path(key: string) {
      return pointer + "/" + key.replaceAll("~", "~0").replaceAll("/", "~1")
    }
    for (const property of shape.required ?? []) {
      if (errors.length >= 50) return
      if (!Object.hasOwn(object, property))
        errors.push({ pointer: path(property), expected: "required property" })
    }
    for (const [key, property] of Object.entries(shape.properties)) {
      if (Object.hasOwn(object, key)) compare(object[key], property, path(key))
    }
  }
  compare(value, schema, "")
  return { schemaId, valid: errors.length === 0, errors }
}
