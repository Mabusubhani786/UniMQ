// The desktop process owns the write end of stdin, including during abnormal exits.
process.stdin.resume()
process.stdin.once("end", () => process.exit(0))
await import("./server.js")
