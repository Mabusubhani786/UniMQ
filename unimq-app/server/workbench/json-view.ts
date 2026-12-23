import { ApiError } from "./input.ts"

interface Node {
  start: number
  end: number
  kind?: "object" | "array"
  children?: { key: string; value: Node }[]
}

export function jsonView(text: string, fullPayload = false) {
  if (!fullPayload && text.length > 65536)
    throw new ApiError(413, "Structured views support up to 64 KiB")
  try {
    JSON.parse(text)
  } catch {
    throw new ApiError(400, "Payload is not valid JSON")
  }
  const lexer = /"(?:[^"\\]|\\.)*"|[{}\[\],:]|[^\s{}\[\],:]+/g
  const tokens = [...text.matchAll(lexer)]
  let index = 0
  let nodes = 0
  function read(depth: number): Node {
    if (depth > 40 || ++nodes > 4096)
      throw new ApiError(
        413,
        "JSON exceeds the structured view depth or node limit"
      )
    const token = tokens[index++]
    if (!token) throw new ApiError(400, "Payload is not valid JSON")
    if (token[0] !== "{" && token[0] !== "[")
      return { start: token.index, end: token.index + token[0].length }
    const object = token[0] === "{"
    const close = object ? "}" : "]"
    const children: NonNullable<Node["children"]> = []
    while (tokens[index]?.[0] !== close) {
      if (children.length) index++
      const key = object
        ? (JSON.parse(tokens[index++]?.[0] ?? '""') as string)
        : String(children.length)
      if (object) index++
      children.push({ key, value: read(depth + 1) })
    }
    const end = tokens[index++]?.index
    if (end === undefined) throw new ApiError(400, "Payload is not valid JSON")
    return {
      start: token.index,
      end: end + 1,
      kind: object ? "object" : "array",
      children,
    }
  }
  return read(0)
}

export function extractJsonPath(text: string, path: string) {
  if (!path.startsWith("$") || path.length > 4096)
    throw new ApiError(400, "Use a bounded JSONPath starting with $")
  const selector =
    /\.([A-Za-z_][A-Za-z_0-9]*|\*)|\[(\*|0|[1-9][0-9]*|"(?:[^"\\]|\\.)*")\]/y
  let nodes = [jsonView(text)]
  let offset = 1
  let depth = 0
  while (offset < path.length) {
    selector.lastIndex = offset
    const match = selector.exec(path)
    const token = match?.[1] ?? match?.[2]
    if (!token || ++depth > 40)
      throw new ApiError(
        400,
        "Use property names, array indexes, or wildcards in JSONPath"
      )
    offset = selector.lastIndex
    const quoted = token.startsWith('"')
    let key = token
    if (quoted) {
      try {
        key = JSON.parse(token) as string
      } catch {
        throw new ApiError(400, "Invalid quoted JSONPath property")
      }
    }
    const wildcard = token === "*"
    const kind = match?.[1] || quoted ? "object" : "array"
    nodes = nodes.flatMap((node) => {
      if (!wildcard && node.kind !== kind) return []
      const matches =
        node.children?.filter((child) => wildcard || child.key === key) ?? []
      if (!wildcard && matches.length > 1)
        throw new ApiError(409, "JSONPath matches a duplicate property")
      return matches.map((child) => child.value)
    })
    if (nodes.length > 256)
      throw new ApiError(413, "Narrow JSONPath to at most 256 matches")
  }
  return nodes.map((node) => text.slice(node.start, node.end))
}

// Preserve the spelling of numbers so large integers cannot round into a match.
export function scalarLiteral(source: string) {
  let value: unknown
  try {
    value = JSON.parse(source)
  } catch {
    throw new ApiError(400, "Expected a JSON scalar literal")
  }
  if (value === null || typeof value === "boolean" || typeof value === "string")
    return JSON.stringify(value)
  if (typeof value === "number") return source.trim()
  throw new ApiError(400, "Expected a JSON scalar literal")
}

export function extractJson(text: string, pointer: string) {
  let node = jsonView(text)
  if (pointer && (!pointer.startsWith("/") || /~(?![01])/.test(pointer)))
    throw new ApiError(400, "Use a valid JSON Pointer")
  for (const part of pointer ? pointer.slice(1).split("/") : []) {
    const key = part.replaceAll("~1", "/").replaceAll("~0", "~")
    const candidates = node.children?.filter((child) => child.key === key) ?? []
    if (candidates.length > 1)
      throw new ApiError(409, "JSON Pointer matches a duplicate property")
    const next = candidates[0]
    if (!next) throw new ApiError(404, "JSON value not found")
    node = next.value
  }
  return text.slice(node.start, node.end)
}
