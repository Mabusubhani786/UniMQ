export function inspectPayload(payload: Buffer) {
  let text: string | null = null
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      payload
    )
  } catch {}
  // Keep parsed and display forms bounded. The Base64 representation preserves all bytes.
  let json: string | undefined
  let format = text === null ? "binary" : "text"
  if (text !== null && payload.length <= 65536) {
    // Validate the JSON grammar without reserializing numbers or duplicate keys.
    try {
      JSON.parse(text)
      format = "json"
      json = text
    } catch {}
  }
  return {
    format,
    text: payload.length <= 65536 ? text : null,
    json,
    base64: payload.toString("base64"),
    hex: payload.length <= 65536 ? payload.toString("hex") : null,
  }
}
