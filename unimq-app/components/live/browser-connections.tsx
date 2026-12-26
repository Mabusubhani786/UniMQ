"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { BrandLogo } from "@/components/workbench/brand-logo"
import { Button } from "@/components/ui/button"
import { ContentSkeleton } from "@/components/ui/skeleton"
import { errorText } from "./api"
import { browserConnections, browserDataChanged } from "./browser-workbench"
import { ConnectionsScreen } from "./connections-screen"

export function BrowserConnections({ desktop = false }: { desktop?: boolean }) {
  const [retry, setRetry] = useState(0)
  const [state, setState] = useState<
    { data: Awaited<ReturnType<typeof browserConnections>> } | { error: string } | null
  >(null)

  useEffect(() => {
    let request = 0
    const load = () => {
      const current = ++request
      void browserConnections().then(
        (data) => { if (current === request) setState({ data }) },
        (error: unknown) => { if (current === request) setState({ error: errorText(error) }) }
      )
    }
    load()
    window.addEventListener(browserDataChanged, load)
    window.addEventListener("focus", load)
    return () => {
      request++
      window.removeEventListener(browserDataChanged, load)
      window.removeEventListener("focus", load)
    }
  }, [retry])

  return (
    <>
      <header className="flex items-center justify-between border-b bg-card px-4 py-2">
        <BrandLogo />
        <Button variant="ghost" render={<Link href="/settings" />} nativeButton={false}>
          Settings
        </Button>
      </header>
      {!state ? (
        <section className="page-content"><ContentSkeleton label={desktop ? "Opening encrypted storage" : "Opening browser storage"} /></section>
      ) : "error" in state ? (
        <section className="page-content space-y-3">
          <p role="alert">Workspace storage couldn’t open. {state.error}</p>
          <Button onClick={() => { setState(null); setRetry(retry + 1) }}>Retry</Button>
        </section>
      ) : (
        <ConnectionsScreen {...state.data} browser />
      )}
    </>
  )
}
