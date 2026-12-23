type Update = { profileId?: string; liveOnly?: boolean }
type Listener = (update: Update) => void

const runtime = globalThis as typeof globalThis & {
  unimqUpdateListeners?: Set<Listener>
}
const listeners = (runtime.unimqUpdateListeners ??= new Set())

export function notifyWorkbench(update: Update = {}) {
  for (const listener of listeners) listener(update)
}

export function workbenchEvents(
  signal: AbortSignal,
  relevant: (update: Update) => boolean,
  snapshot: () => unknown
) {
  if (listeners.size >= 64)
    return new Response("Too many open workbench streams", { status: 503 })

  const encoder = new TextEncoder()
  let stop: () => void
  let schedule: () => void
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let timer: ReturnType<typeof setTimeout> | undefined
      let dirty = true
      const writable = () => (controller.desiredSize ?? 0) > 0
      schedule = () => {
        if (!dirty || timer || !writable()) return
        timer = setTimeout(() => {
          timer = undefined
          if (!dirty || !writable()) return
          try {
            const payload = JSON.stringify(snapshot())
            dirty = false
            controller.enqueue(encoder.encode(`data: ${payload}\n\n`))
          } catch (error) {
            stop()
            controller.error(error)
          }
        }, 150)
      }
      const listener: Listener = (update) => {
        if (!relevant(update)) return
        dirty = true
        schedule()
      }
      const heartbeat = setInterval(() => {
        if (writable() && !dirty)
          controller.enqueue(encoder.encode(": keepalive\n\n"))
      }, 20_000)
      const abort = () => {
        stop()
        controller.close()
      }
      stop = () => {
        clearTimeout(timer)
        clearInterval(heartbeat)
        listeners.delete(listener)
        signal.removeEventListener("abort", abort)
      }
      if (signal.aborted) {
        abort()
        return
      }
      listeners.add(listener)
      signal.addEventListener("abort", abort, { once: true })
      schedule()
    },
    pull: () => schedule(),
    cancel: () => stop(),
  })
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  })
}
