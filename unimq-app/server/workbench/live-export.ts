import { ApiError, payloadLimit } from "./input.ts"

type Capture = {
  write: (record: string) => void
  finish: () => void
  profileId: string
}
const runtime = globalThis as typeof globalThis & {
  unimqLiveExports?: Map<string, Capture>
}
const captures = (runtime.unimqLiveExports ??= new Map<string, Capture>())

export function startLiveExport(
  profileId: string,
  id: string,
  signal: AbortSignal
) {
  if (captures.has(id) || captures.size >= 8)
    throw new ApiError(409, "The live export limit was reached")
  const utf8 = new TextEncoder()
  let cancel: () => void
  const body = new ReadableStream<Uint8Array>(
    {
      start(controller) {
        let first = true
        cancel = () => {
          captures.delete(id)
          signal.removeEventListener("abort", abort)
        }
        const finish = () => {
          cancel()
          controller.enqueue(utf8.encode(first ? "]\n" : "\n]\n"))
          controller.close()
        }
        const abort = () => {
          cancel()
          controller.close()
        }
        if (signal.aborted) {
          abort()
          return
        }
        captures.set(id, {
          profileId,
          finish,
          write(record) {
            if ((controller.desiredSize ?? 0) <= 0) {
              cancel()
              controller.error(
                new Error("Live export could not keep up with the broker")
              )
              return
            }
            controller.enqueue(utf8.encode((first ? "\n" : ",\n") + record))
            first = false
          },
        })
        signal.addEventListener("abort", abort, { once: true })
        controller.enqueue(utf8.encode("["))
      },
      cancel: () => cancel(),
    },
    new ByteLengthQueuingStrategy({ highWaterMark: 2 * payloadLimit })
  )
  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  })
}

export function stopLiveExport(profileId: string, id?: string) {
  for (const [key, capture] of captures) {
    if (capture.profileId === profileId && (id === undefined || key === id))
      capture.finish()
  }
}

export function writeLiveExport(
  profileId: string,
  message: {
    topic: string
    receivedAt: number
    qos: number
    retained: boolean
  },
  payload: Buffer
) {
  let record: string | undefined
  for (const capture of captures.values()) {
    if (capture.profileId !== profileId) continue
    record ??= JSON.stringify({
      topic: message.topic,
      receivedAt: new Date(message.receivedAt).toISOString(),
      qos: message.qos,
      retained: message.retained,
      bytes: payload.length,
      payload: { encoding: "base64", data: payload.toString("base64") },
    })
    capture.write(record)
  }
}
