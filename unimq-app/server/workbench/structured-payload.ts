import { parse as parseCsv } from "csv-parse/sync"
import { SaxesParser } from "saxes"
import {
  isAlias,
  isMap,
  isScalar,
  isSeq,
  parseDocument,
  type Node as YamlNode,
} from "yaml"
import { ApiError } from "./input.ts"
import { jsonView } from "./json-view.ts"

export interface PayloadNode {
  label: string
  children?: PayloadNode[]
  text?: string
}

const maxDepth = 40
const maxNodes = 4096
export const formats = ["json", "xml", "yaml", "csv"] as const

export function jsonPayloadTree(text: string, fullPayload = false) {
  function view(node: ReturnType<typeof jsonView>, label: string): PayloadNode {
    return node.children?.length
      ? {
          label,
          children: node.children.map(({ key, value }) => view(value, key)),
        }
      : { label, text: text.slice(node.start, node.end) }
  }
  return view(jsonView(text, fullPayload), "JSON")
}

export function structuredPayload(
  payload: Buffer,
  format: (typeof formats)[number]
) {
  if (payload.length > 65536)
    throw new ApiError(413, "Structured views support up to 64 KiB")
  let text: string
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      payload
    )
  } catch {
    throw new ApiError(400, "Payload is not valid UTF-8")
  }
  let nodes = 0
  function budget(depth: number) {
    if (depth > maxDepth || ++nodes > maxNodes)
      throw new ApiError(413, "Structured view exceeds its depth or node limit")
  }

  if (format === "json") {
    return { format, tree: jsonPayloadTree(text) }
  }

  try {
    if (format === "xml") {
      const root: PayloadNode = { label: "XML", children: [] }
      const stack = [root]
      const parser = new SaxesParser({ xmlns: false })
      parser.on("doctype", () => {
        throw new ApiError(
          400,
          "XML document types and external entities are disabled"
        )
      })
      parser.on("error", () => {
        throw new ApiError(400, "Payload is not valid XML")
      })
      function append(node: PayloadNode) {
        budget(stack.length)
        stack.at(-1)?.children?.push(node)
      }
      parser.on("opentag", (tag) => {
        const node: PayloadNode = { label: tag.name, children: [] }
        append(node)
        stack.push(node)
        for (const [label, value] of Object.entries(tag.attributes))
          append({ label: "@" + label, text: value })
      })
      parser.on("closetag", () => {
        stack.pop()
      })
      parser.on("text", (value) => {
        if (value.trim()) append({ label: "#text", text: value })
      })
      parser.on("cdata", (value) => append({ label: "#cdata", text: value }))
      parser.write(text).close()
      return { format, tree: root }
    }

    if (format === "yaml") {
      const doc = parseDocument(text, {
        version: "1.2",
        schema: "core",
        strict: true,
        uniqueKeys: true,
        intAsBigInt: true,
        logLevel: "silent",
      })
      if (doc.errors.length || doc.warnings.length)
        throw new ApiError(400, "Payload is not supported data-only YAML")
      function view(
        node: YamlNode | null,
        label: string,
        depth: number
      ): PayloadNode {
        budget(depth)
        if (isAlias(node) || node?.tag)
          throw new ApiError(400, "YAML aliases and explicit tags are disabled")
        if (isScalar(node)) {
          const start = node.range?.[0]
          const end = node.range?.[1]
          return {
            label,
            text:
              start !== undefined && end !== undefined
                ? text.slice(start, end)
                : String(node.value),
          }
        }
        if (isSeq<YamlNode | null>(node)) {
          return {
            label,
            children: node.items.map((item, index) =>
              view(item, String(index), depth + 1)
            ),
          }
        }
        if (isMap<YamlNode | null, YamlNode | null>(node)) {
          return {
            label,
            children: node.items.map(({ key, value }) => {
              if (!isScalar(key) || key.tag)
                throw new ApiError(400, "Structured YAML keys must be scalars")
              return view(value, String(key.value), depth + 1)
            }),
          }
        }
        return { label, text: "null" }
      }
      return { format, tree: view(doc.contents, "YAML", 0) }
    }

    const rows = parseCsv(text, {
      bom: true,
      skip_empty_lines: true,
      max_record_size: 8192,
      relax_column_count: false,
    }) as string[][]
    if (
      rows.length > 500 ||
      (rows[0]?.length ?? 0) > 50 ||
      rows.length * (rows[0]?.length ?? 0) > maxNodes
    ) {
      throw new ApiError(
        413,
        "CSV exceeds the structured view row or column limit"
      )
    }
    return { format, rows }
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(
      400,
      `Payload could not be parsed as ${format.toUpperCase()}`
    )
  }
}

export function comparePayloads(left: Buffer, right: Buffer) {
  const shared = Math.min(left.length, right.length)
  let start = 0
  while (start < shared && left[start] === right[start]) start++
  let suffix = 0
  while (
    suffix < shared - start &&
    left[left.length - 1 - suffix] === right[right.length - 1 - suffix]
  )
    suffix++
  return {
    equal: start === left.length && start === right.length,
    start,
    left: {
      bytes: left.length,
      changed: left.length - start - suffix,
      sampleHex: left
        .subarray(start, Math.min(left.length - suffix, start + 128))
        .toString("hex"),
    },
    right: {
      bytes: right.length,
      changed: right.length - start - suffix,
      sampleHex: right
        .subarray(start, Math.min(right.length - suffix, start + 128))
        .toString("hex"),
    },
  }
}
