import { isIP } from "node:net"
import { z } from "zod"

export class ApiError extends Error {
  readonly status: 400 | 403 | 404 | 409 | 413 | 429 | 502 | 503

  constructor(status: ApiError["status"], message: string) {
    super(message)
    this.status = status
  }
}

export const payloadLimit = 4 * 1024 * 1024
const mqttText = z
  .string()
  .refine(
    (text) =>
      Buffer.byteLength(text) <= 65535 &&
      text.isWellFormed() &&
      !text.includes("\0")
  )
export const topic = mqttText.refine(
  (text) => text.length > 0 && !/[+#]/.test(text),
  "Expected a concrete MQTT topic"
)
export const filter = mqttText.refine((text) => {
  let levels = text.split("/")
  if (levels[0] === "$share") {
    const group = levels[1]
    if (!group || /[+#]/.test(group) || !levels.slice(2).join("/")) return false
    levels = levels.slice(2)
  }
  return (
    text.length > 0 &&
    levels.every(
      (level, i) =>
        (!level.includes("+") || level === "+") &&
        (!level.includes("#") || (level === "#" && i === levels.length - 1))
    )
  )
}, "Invalid MQTT topic filter")
export const qos = z.union([z.literal(0), z.literal(1), z.literal(2)])
export const id = z.string().min(1).max(64)
export const profile = z.strictObject({
  name: z.string().trim().min(1).max(256),
  host: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(253)
    .refine(
      (host) =>
        Boolean(isIP(host)) ||
        /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(
          host
        ),
      "Enter a hostname or IP address"
    ),
  port: z.number().int().min(1).max(65535),
  transport: z.enum(["tcp", "tls", "ws", "wss"]),
  protocol: z.enum(["3.1.1", "5.0"]),
  websocketPath: z
    .string()
    .max(2048)
    .regex(/^\/(?!\/)[^?#\s\\]*$/)
    .optional(),
  clientId: mqttText.refine((value) => value.length > 0).optional(),
  username: mqttText.optional(),
  reconnect: z.boolean().optional(),
  persistentSession: z.boolean().optional(),
  caDer: z
    .base64()
    .max(512 * 1024)
    .optional(),
  caBundle: z
    .string()
    .max(512 * 1024)
    .optional(),
})
export const credentials = z
  .strictObject({
    password: mqttText.optional(),
    cert: z
      .string()
      .max(512 * 1024)
      .optional(),
    key: z
      .string()
      .max(256 * 1024)
      .optional(),
    pfx: z
      .base64()
      .max(512 * 1024)
      .optional(),
    passphrase: z.string().max(4096).optional(),
    allowPlaintext: z.boolean().default(false),
  })
  .refine(
    ({ cert, key, pfx, passphrase }) =>
      Boolean(cert) === Boolean(key) &&
      !(pfx && (cert || key)) &&
      (!passphrase || Boolean(key || pfx)),
    "Provide either certificate and key together or a PKCS#12 bundle"
  )
export const mqtt5Properties = z.strictObject({
  contentType: mqttText.optional(),
  payloadFormatIndicator: z.boolean().optional(),
  messageExpiryInterval: z.number().int().min(0).max(4294967295).optional(),
  responseTopic: topic.optional(),
  correlationData: z.base64().max(8192).optional(),
})
export const publication = z.strictObject({
  requestId: id,
  topic,
  payload: z.string().max(payloadLimit * 2),
  encoding: z.enum(["utf8", "json", "hex", "base64"]).default("utf8"),
  qos: qos.default(0),
  retain: z.boolean().default(false),
  properties: mqtt5Properties.optional(),
})
export const subscription = z.strictObject({
  filter,
  qos: qos.default(0),
  noLocal: z.boolean().default(false),
  retainAsPublished: z.boolean().default(false),
  retainHandling: qos.default(0),
  identifier: z.number().int().min(1).max(268435455).optional(),
})
export const historyQuery = z.strictObject({
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  topic: filter.optional(),
  text: z.string().max(256).optional(),
  regex: z.string().min(1).max(128).optional(),
  jsonPointer: z.string().max(1024).optional(),
  jsonLiteral: z.string().max(256).optional(),
  direction: z.enum(["inbound", "outbound"]).optional(),
  pinned: z.enum(["true", "false"]).optional(),
  qos: z.enum(["0", "1", "2"]).optional(),
  from: z.coerce.number().int().nonnegative().optional(),
  to: z.coerce.number().int().nonnegative().optional(),
})

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new ApiError(
      400,
      issue
        ? [issue.path.join("."), issue.message].filter(Boolean).join(": ")
        : "Invalid input"
    )
  }
  return result.data
}

export function payloadBytes(
  value: Pick<z.infer<typeof publication>, "payload" | "encoding">
) {
  const { encoding, payload } = value
  if (encoding === "json") {
    try {
      JSON.parse(payload)
    } catch {
      throw new ApiError(400, "Invalid JSON payload")
    }
  }
  if (encoding === "hex" && !/^(?:[0-9a-f]{2})*$/i.test(payload))
    throw new ApiError(400, "Invalid hex payload")
  if (encoding === "base64" && !z.base64().safeParse(payload).success)
    throw new ApiError(400, "Invalid Base64 payload")
  const bytes = Buffer.from(payload, encoding === "json" ? "utf8" : encoding)
  if (bytes.length > payloadLimit)
    throw new ApiError(413, "Payload exceeds 4 MiB")
  return bytes
}

export function matchesFilter(topicName: string, topicFilter: string) {
  if (topicFilter.startsWith("$share/"))
    topicFilter = topicFilter.split("/").slice(2).join("/")
  if (topicName.startsWith("$") && /^[+#]/.test(topicFilter)) return false
  const levels = topicName.split("/")
  const wanted = topicFilter.split("/")
  for (const [index, part] of wanted.entries()) {
    if (part === "#") return true
    if (index >= levels.length || (part !== "+" && part !== levels[index]))
      return false
  }
  return wanted.length === levels.length
}
