"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { BrandLogo } from "@/components/workbench/brand-logo"
import { ScreenHeader, Status } from "@/components/workbench/ui"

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
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)]">
      <div className="border-b border-border bg-card px-4 py-2 [&>.screen-header]:mb-0">
        <ScreenHeader title="Desktop storage">
          <BrandLogo />
        </ScreenHeader>
      </div>
      <main className="page-content min-h-0 overflow-auto">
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
    </div>
  )
}
