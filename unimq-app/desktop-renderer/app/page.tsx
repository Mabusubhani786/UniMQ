"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { ScreenHeader, Status } from "@/components/workbench/ui"
import wordmark from "@/public/unimq-wordmark.png"

type Readiness = {
  state: "opening" | "ready" | "unavailable" | "error"
  schemaVersion?: number
  reason?: string
}

async function readStorage(): Promise<Readiness> {
  const tauri = (
    window as Window & {
      __TAURI__?: {
        core: { invoke: (command: "storage_readiness") => Promise<Readiness> }
      }
    }
  ).__TAURI__
  if (!tauri)
    return {
      state: "unavailable",
      reason: "Open this renderer in the UniMQ desktop app.",
    }
  try {
    return await tauri.core.invoke("storage_readiness")
  } catch {
    return {
      state: "error",
      reason: "The native storage status is unavailable.",
    }
  }
}

export default function DesktopHome() {
  const [status, setStatus] = useState<Readiness>({ state: "opening" })

  useEffect(() => {
    if (status.state !== "opening") return
    let canceled = false
    const check = () => {
      void readStorage().then((result) => {
        if (!canceled) setStatus(result)
      })
    }
    check()
    const timer = setInterval(check, 500)
    return () => {
      canceled = true
      clearInterval(timer)
    }
  }, [status.state])

  return (
    <main className="page-content">
      <ScreenHeader title="Desktop storage">
        <Image src={wordmark} alt="UniMQ" width={120} height={40} unoptimized />
      </ScreenHeader>
      <section
        className="glass-card live-panel form-stack"
        aria-label="Protected local storage"
      >
        <h2>Protected local storage</h2>
        <div role="status">
          <Status
            tone={
              status.state === "ready"
                ? "good"
                : status.state === "opening"
                  ? "pending"
                  : "alert"
            }
          >
            {status.state === "ready"
              ? `Ready · schema ${status.schemaVersion}`
              : status.state === "opening"
                ? "Opening store"
                : "Storage unavailable"}
          </Status>
          {status.reason && <p>{status.reason}</p>}
        </div>
        <Button
          variant="outline"
          type="button"
          onClick={() => void readStorage().then(setStatus)}
        >
          Check storage
        </Button>
      </section>
    </main>
  )
}
