"use client"

import { Play, Square } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { liveExportFilename } from "@/lib/live-export-filename"
import { actionFailure, actionSuccess, api } from "./api"

type SaveWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string
  }) => Promise<FileSystemFileHandle>
}

export function LiveExport({
  root,
  canStart,
  connectionName,
  topic,
}: {
  root: string
  canStart: boolean
  connectionName: string
  topic?: string
}) {
  const [state, setState] = useState<
    "idle" | "starting" | "recording" | "stopping"
  >("idle")
  const [failure, setFailure] = useState("")
  const capture = useRef<{ id: string; controller: AbortController }>(null)

  useEffect(() => () => capture.current?.controller.abort(), [])

  async function start() {
    if (!canStart || capture.current) return
    const id = crypto.randomUUID()
    const controller = new AbortController()
    capture.current = { id, controller }
    setState("starting")
    setFailure("")
    const name = liveExportFilename(connectionName, topic)
    let writer: FileSystemWritableFileStream | undefined
    try {
      const fileWindow = window as SaveWindow
      if (fileWindow.showSaveFilePicker) {
        const file = await fileWindow.showSaveFilePicker({
          suggestedName: name,
        })
        if (controller.signal.aborted) return
        writer = await file.createWritable()
      }

      const response = await fetch(`/api${root}/exports/${id}`, {
        method: "POST",
        signal: controller.signal,
        cache: "no-store",
      })
      if (!response.ok || !response.body) {
        const result = await response.json().catch(() => ({}))
        throw new Error(result.error ?? "Live export could not start")
      }
      setState("recording")
      const chunks: ArrayBuffer[] = []
      let bytes = 0
      const reader = response.body.getReader()
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          const chunk = new Uint8Array(value).buffer
          if (writer) {
            await writer.write(chunk)
          } else {
            bytes += chunk.byteLength
            if (bytes > 16 * 1024 * 1024)
              throw new Error(
                "Live export exceeded this browser’s 16 MiB download buffer"
              )
            chunks.push(chunk)
          }
        }
      } finally {
        reader.releaseLock()
      }
      if (writer) await writer.close()
      else {
        const url = URL.createObjectURL(
          new Blob(chunks, { type: "application/json" })
        )
        const link = document.createElement("a")
        link.href = url
        link.download = name
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 5000)
      }
      actionSuccess(
        writer ? "Live export saved" : "Live export download started"
      )
    } catch (error) {
      await writer?.abort().catch(() => {})
      if (
        !controller.signal.aborted &&
        !(error instanceof DOMException && error.name === "AbortError")
      )
        setFailure(actionFailure("Live export failed", error))
    } finally {
      controller.abort()
      capture.current = null
      setState("idle")
    }
  }

  async function stop() {
    const active = capture.current
    if (!active) return
    setState("stopping")
    setFailure("")
    try {
      await api(`${root}/exports/${active.id}`, { method: "DELETE" })
    } catch (error) {
      if (capture.current === active) {
        setState("recording")
        setFailure(actionFailure("Live export failed", error))
      }
    }
  }

  return (
    <div className="grid justify-items-end gap-1 text-right">
      {state === "idle" || state === "starting" ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={start}
          disabled={!canStart || state === "starting"}
          aria-busy={state === "starting" || undefined}
        >
          {state === "starting" ? (
            <Spinner
              data-icon="inline-start"
              aria-hidden="true"
              className="size-3 motion-reduce:animate-none"
            />
          ) : (
            <Play data-icon="inline-start" className="size-3" />
          )}
          Start export
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={stop}
          disabled={state === "stopping"}
          aria-busy={state === "stopping" || undefined}
        >
          {state === "stopping" ? (
            <Spinner
              data-icon="inline-start"
              aria-hidden="true"
              className="motion-reduce:animate-none"
            />
          ) : (
            <Square data-icon="inline-start" fill="currentColor" />
          )}
          Stop export
        </Button>
      )}
      {failure && (
        <p className="max-w-56 text-xs text-destructive" role="alert">
          {failure}
        </p>
      )}
    </div>
  )
}
