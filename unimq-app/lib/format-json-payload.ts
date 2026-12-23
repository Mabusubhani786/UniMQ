/** Format a validated JSON payload without changing its literals or key order. */
export function formatJsonPayload(source: string) {
  const tokens = source.match(/"(?:[^"\\]|\\.)*"|[{}\[\],:]|[^\s{}\[\],:]+/g)
  if (!tokens) return source
  let depth = 0
  function line() {
    return "\n" + "  ".repeat(Math.min(16, depth))
  }
  return tokens
    .map((token, index) => {
      const next = tokens[index + 1]
      const previous = tokens[index - 1]
      switch (token) {
        case "{":
        case "[":
          depth++
          return token + (next === "}" || next === "]" ? "" : line())
        case "}":
        case "]":
          depth--
          return (previous === "{" || previous === "[" ? "" : line()) + token
        case ",":
          return token + line()
        case ":":
          return ": "
        default:
          return token
      }
    })
    .join("")
}
