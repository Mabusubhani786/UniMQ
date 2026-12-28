"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { BrandLogo } from "@/components/workbench/brand-logo"
import { ScreenHeaderTarget } from "@/components/workbench/ui"
import { Button } from "@/components/ui/button"
import { ContentSkeleton } from "@/components/ui/skeleton"
import { errorText } from "./api"
import { browserConnections, browserDataChanged } from "./browser-workbench"
import { ConnectionsScreen } from "./connections-screen"

export function BrowserConnections() {
  const [retry, setRetry] = useState(0)
  const [pageHeader, setPageHeader] = useState<HTMLDivElement | null>(null)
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
    <div className="app-shell connection-theme" data-view="connections">
      <header className="glass-chrome app-header">
        <div className="app-header-inner">
          <div className="app-brand-group">
            <BrandLogo />
            <span className="app-header-divider" aria-hidden="true">/</span>
          </div>
          <div className="app-page-context min-w-0">
            <div className="app-page-header" ref={setPageHeader} />
          </div>
          <Button variant="outline" className="app-header-menu" render={<Link href="/settings" />} nativeButton={false}>
            Settings
          </Button>
        </div>
      </header>
      <main className="app-main">
        {!state ? (
          <section className="page-content"><ContentSkeleton label="Opening browser storage" /></section>
        ) : "error" in state ? (
          <section className="page-content space-y-3">
            <p role="alert">Workspace storage couldn’t open. {state.error}</p>
            <Button onClick={() => { setState(null); setRetry(retry + 1) }}>Retry</Button>
          </section>
        ) : (
          <ScreenHeaderTarget.Provider value={pageHeader}>
            <ConnectionsScreen {...state.data} browser />
          </ScreenHeaderTarget.Provider>
        )}
      </main>
    </div>
  )
}
