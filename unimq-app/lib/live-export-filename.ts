function safePart(value: string, byteLimit: number) {
  const safe = value
    .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/g, "")
  const bytes = new TextEncoder().encode(safe)
  return new TextDecoder()
    .decode(bytes.subarray(0, byteLimit))
    .replace(/\uFFFD$/, "")
}

export function liveExportFilename(
  connection: string,
  topic?: string,
  now = new Date()
) {
  const name = safePart(connection, 96) || "connection"
  const path = topic
    ? safePart(topic.replaceAll("/", "_"), 124) || "topic"
    : "all_topics"
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-")
  const hour = now.getHours()
  const time = [hour % 12 || 12, now.getMinutes(), now.getSeconds()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-")

  return `${name}_${path}_${date}_${time}_${hour < 12 ? "AM" : "PM"}.json`
}
