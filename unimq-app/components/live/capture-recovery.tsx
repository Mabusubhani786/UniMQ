"use client"

import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { errorText } from "./api"

import { recoverCapture } from "./capture-file"

export function CaptureRecovery() {
  const [result, setResult] =
    useState<Awaited<ReturnType<typeof recoverCapture>>>()
  const [status, setStatus] = useState("")
  const selection = useRef(0)
  return (
    <details className="glass-card live-panel">
      <summary>Recover an interrupted NDJSON capture</summary>
      <label>
        Capture segment to inspect
        <input
          type="file"
          accept=".ndjson,application/x-ndjson"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            const current = ++selection.current
            setResult(undefined)
            setStatus("")
            if (!file) return
            try {
              const report = await recoverCapture(file)
              if (current !== selection.current) return
              setResult(report)
              setStatus(
                `${report.records} intact messages · ${report.excluded} trailing bytes excluded · ${report.hasEnd ? "completion record present" : "completion record absent"}`
              )
            } catch (error) {
              if (current === selection.current) setStatus(errorText(error))
            }
          }}
        />
      </label>
      {status && <p role="status">{status}</p>}
      {result && result.content.size > 0 && (
        <Button
          variant="outline"
          onClick={() => {
            const url = URL.createObjectURL(result.content)
            const link = document.createElement("a")
            link.href = url
            link.download = "unimq-capture-recovered.ndjson"
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
          }}
        >
          Download intact records
        </Button>
      )}
    </details>
  )
}
