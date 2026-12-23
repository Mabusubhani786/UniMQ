export function inspectPayload(payload: Buffer) {
  let text: string | null = null
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      payload
    )
  } catch {}
  // Keep the original source, including numeric literals and duplicate keys.
  let json: string | undefined
  let format = text === null ? "binary" : "text"
  if (text !== null) {
    // Validate the JSON grammar without reserializing numbers or duplicate keys.
    try {
      JSON.parse(text)
      format = "json"
      json = text
    } catch {}
  }
  return {
    format,
    text,
    json,
    base64: payload.toString("base64"),
    hex:
      text === null || payload.length <= 65536 ? payload.toString("hex") : null,
  }
}
