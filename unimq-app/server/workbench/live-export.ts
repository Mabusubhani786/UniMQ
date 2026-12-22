import { ApiError, matchesFilter, payloadLimit } from "./input.ts"

interface Packet {
  topic: string
  payload: Buffer
  qos: number
  retain: boolean
}

interface ExportSink {
  append(packet: Packet): void
  close(reason: string): void
}
const sinks = new Map<string, Set<ExportSink>>()
let count = 0

export function exportObservation(generationId: string, packet: Packet) {
  for (const sink of sinks.get(generationId) ?? []) sink.append(packet)
}

export function closeExports(generationId: string) {
  for (const sink of sinks.get(generationId) ?? [])
    sink.close("Broker disconnected")
}

export function liveExport(
  generationId: string,
  filter: string,
  signal: AbortSignal
) {
  if (count >= 10) throw new ApiError(429, "Live export limit reached")
  const group = sinks.get(generationId) ?? new Set<ExportSink>()
  const encoder = new TextEncoder()
  let timer: ReturnType<typeof setTimeout>
  let cleanup: (() => void) | undefined
  let written = 0
  return new ReadableStream<Uint8Array>(
    {
      start(controller) {
        const finish = (reason: string) => {
          cleanup?.()
          controller.enqueue(
            encoder.encode(
              JSON.stringify({ type: "end", records: written, reason }) + "\n"
            )
          )
          controller.close()
        }
        const sink: ExportSink = {
          append(packet) {
            if (!matchesFilter(packet.topic, filter)) return
            if (
              packet.payload.length > payloadLimit ||
              (controller.desiredSize ?? 0) < 1
            ) {
              finish("Capture interrupted by the stream capacity limit")
              return
            }
            const chunk = encoder.encode(
              JSON.stringify({
                type: "message",
                topic: packet.topic,
                qos: packet.qos,
                retained: packet.retain,
                observedAt: Date.now(),
                base64: packet.payload.toString("base64"),
              }) + "\n"
            )
            if (chunk.byteLength > (controller.desiredSize ?? 0)) {
              finish("Capture interrupted by the stream capacity limit")
              return
            }
            controller.enqueue(chunk)
            written++
          },
          close: finish,
        }
        const abort = () => {
          cleanup?.()
          controller.close()
        }
        cleanup = () => {
          clearTimeout(timer)
          if (group.delete(sink)) count--
          if (!group.size) sinks.delete(generationId)
          signal.removeEventListener("abort", abort)
        }
        if (signal.aborted) {
          controller.close()
          return
        }
        group.add(sink)
        sinks.set(generationId, group)
        count++
        signal.addEventListener("abort", abort, { once: true })
        timer = setTimeout(
          () => finish("Stream duration limit reached"),
          120000
        )
        timer.unref()
      },
      cancel() {
        cleanup?.()
      },
    },
    { highWaterMark: 8 * 1024 * 1024, size: (chunk) => chunk.byteLength }
  )
}
