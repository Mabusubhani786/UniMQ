"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { errorText } from "./api"
import { captureFile } from "./capture-file"
import type { Profile } from "./types"

type ExportProfile = Pick<Profile, "id" | "name">
export function ExportForm({ profiles }: { profiles: ExportProfile[] }) {
  const [profile, setProfile] = useState(profiles[0]?.id ?? "")
  const [topic, setTopic] = useState("")
  const [format, setFormat] = useState("ndjson")
  const [status, setStatus] = useState("")
  const [running, setRunning] = useState(false)
  const [segmentMiB, setSegmentMiB] = useState(0)
  const stream = useRef<AbortController | null>(null)
  useEffect(() => () => stream.current?.abort(), [])
  const root = `/api/profiles/${encodeURIComponent(profile)}`
  const snapshot = new URLSearchParams({
    format,
    limit: "25",
    ...(topic ? { topic } : {}),
  })

  async function start(event: FormEvent) {
    event.preventDefault()
    if (stream.current) return
    const controller = new AbortController()
    stream.current = controller
    setRunning(true)
    let destination: Awaited<ReturnType<typeof captureFile>> | undefined
    let ending = ""
    let records = 0
    let endReason: string | undefined
    try {
      destination = await captureFile(segmentMiB * 1024 * 1024)
      const response = await fetch(
        `${root}/stream?${new URLSearchParams({ filter: topic || "#" })}`,
        { signal: controller.signal, cache: "no-store" }
      )
      if (!response.ok || !response.body)
        throw new Error(
          (await response.json()).error ?? "Unable to stream messages"
        )
      setStatus("Capturing live messages")
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      const encoder = new TextEncoder()
      let pendingLine = ""
      try {
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          pendingLine += decoder.decode(value, { stream: true })
          const lines = pendingLine.split("\n")
          pendingLine = lines.pop() ?? ""
          for (const line of lines) {
            const record = JSON.parse(line)
            if (record.type === "end") {
              endReason = String(record.reason)
              continue
            }
            const chunk = encoder.encode(line + "\n")
            await destination.write(chunk)
            records++
          }
          if (pendingLine.length > 8 * 1024 * 1024)
            throw new Error("A capture record exceeds the browser buffer limit")
          setStatus(
            `${records} captured records · ${destination.savedSegments} completed files`
          )
        }
        ending = endReason || "Stream ended without a completion record"
      } finally {
        await reader.cancel().catch(() => {})
      }
    } catch (error) {
      ending = controller.signal.aborted ? "Capture stopped" : errorText(error)
      if (controller.signal.aborted) endReason = ending
    } finally {
      try {
        if (destination && endReason !== undefined) {
          const summary =
            JSON.stringify({ type: "end", records, reason: endReason }) + "\n"
          await destination
            .write(new TextEncoder().encode(summary))
            .catch((error) => {
              ending = `${ending} · ${errorText(error)}`
            })
        }
        const result = await destination?.finish()
        setStatus(
          result
            ? `${ending} · ${records} records captured · ${result}`
            : ending
        )
      } catch (error) {
        setStatus(
          `${errorText(error)} · ${destination?.savedSegments ?? 0} completed files before the failure`
        )
      }
      stream.current = null
      setRunning(false)
    }
  }

  return (
    <form className="glass-card live-panel form-stack" onSubmit={start}>
      <label>
        Broker
        <select
          value={profile}
          disabled={running}
          onChange={(event) => setProfile(event.target.value)}
        >
          {profiles.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Topic filter
        <input
          disabled={running}
          value={topic}
          placeholder="All topics"
          onChange={(event) => setTopic(event.target.value)}
        />
      </label>
      <label>
        Snapshot format
        <select
          value={format}
          onChange={(event) => setFormat(event.target.value)}
        >
          <option value="ndjson">NDJSON</option>
          <option value="json">JSON</option>
          <option value="csv">CSV</option>
        </select>
      </label>
      <label>
        Rotate live capture files
        <select
          disabled={running}
          value={segmentMiB}
          onChange={(event) => setSegmentMiB(Number(event.target.value))}
        >
          <option value="0">Single file or browser download</option>
          <option value="8">Every 8 MiB in a selected directory</option>
          <option value="32">Every 32 MiB in a selected directory</option>
          <option value="64">Every 64 MiB in a selected directory</option>
        </select>
      </label>
      <div className="actions">
        <a className="text-link" href={`${root}/export?${snapshot}`} download>
          Download latest 25 matching messages
        </a>
        {running ? (
          <Button type="button" onClick={() => stream.current?.abort()}>
            Stop capture
          </Button>
        ) : (
          <Button type="submit">Capture live NDJSON</Button>
        )}
      </div>
      {status && <p role="status">{status}</p>}
    </form>
  )
}
