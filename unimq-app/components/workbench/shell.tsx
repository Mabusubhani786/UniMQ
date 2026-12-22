"use client"

import { Dialog } from "@base-ui/react/dialog"
import {
  Activity,
  Cable,
  ChevronDown,
  Download,
  Menu,
  Moon,
  Network,
  Search,
  Settings2,
  Sun,
  Terminal,
} from "lucide-react"
import Link from "next/link"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { GlassDialog, Status } from "./ui"
import { usePathname, useRouter } from "next/navigation"
import { api } from "@/components/live/api"
import { defaultShortcuts, type Command, type Shortcuts } from "@/lib/shortcuts"
import { useEffect, useRef, useState, type ReactNode } from "react"

const navigation = {
  connections: {
    title: "Connections",
    path: "/connections",
    icon: Cable,
  },
  workbench: {
    title: "Workbench",
    path: "/",
    icon: Terminal,
  },
  history: {
    title: "History & Search",
    path: "/history",
    icon: Search,
  },
  exports: {
    title: "Exports",
    path: "/exports",
    icon: Download,
  },
  diagnostics: {
    title: "Diagnostics",
    path: "/diagnostics",
    icon: Activity,
  },
  settings: {
    title: "Settings",
    path: "/settings",
    icon: Settings2,
  },
}

const views = Object.keys(navigation) as (keyof typeof navigation)[]

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const view = views.find(
    (key) =>
      navigation[key].path === pathname ||
      pathname.startsWith(navigation[key].path + "/")
  )
  const { resolvedTheme, setTheme } = useTheme()
  const router = useRouter()
  const [shortcuts, setShortcuts] = useState(defaultShortcuts)
  const commandTrigger = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    function refreshShortcuts() {
      void api<Shortcuts>("/settings/shortcuts", { signal: controller.signal })
        .then(setShortcuts)
        .catch(() => {})
    }
    refreshShortcuts()
    window.addEventListener("unimq-shortcuts", refreshShortcuts)
    return () => {
      controller.abort()
      window.removeEventListener("unimq-shortcuts", refreshShortcuts)
    }
  }, [])
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.repeat ||
        event.isComposing ||
        document.querySelector('[role="dialog"][aria-modal="true"]') ||
        (event.target instanceof HTMLElement &&
          event.target.closest("input,textarea,[contenteditable=true],select"))
      )
        return
      const key = event.code.startsWith("Key")
        ? event.code.slice(3)
        : event.key.toUpperCase()
      const chord = `Mod+${event.shiftKey ? "Shift+" : ""}${key}`
      const command = (Object.keys(shortcuts) as Command[]).find(
        (name) => shortcuts[name] === chord
      )
      if (!command) return
      event.preventDefault()
      if (command === "palette") commandTrigger.current?.click()
      else router.push(navigation[command].path)
    }
    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  }, [router, shortcuts])

  return (
    <div className="app-shell">
      <a className="skip-nav" href="#main-content">
        Skip to content
      </a>
      <header className="glass-chrome app-header">
        <Link href="/" className="brand">
          <Network aria-hidden="true" />
          <span>UniMQ</span>
        </Link>
        <GlassDialog
          title="Workspaces"
          description="Open or manage saved workspaces."
          trigger={
            <Button variant="outline" className="workspace-trigger">
              <Network data-icon="inline-start" />
              Workspaces
              <ChevronDown data-icon="inline-end" />
            </Button>
          }
        >
          <div className="glass-card workspace-option">
            <div>
              <strong>Workspaces</strong>
              <p className="muted">MQTT Workbench · Local runtime</p>
            </div>
            <Link href="/settings" className="text-link">
              Settings
            </Link>
          </div>
        </GlassDialog>
        <p className="broker-context">
          <strong>MQTT Workbench</strong>
          <span className="mono muted">Local runtime</span>
        </p>
        <div className="header-actions">
          <Status>Local</Status>
          <GlassDialog
            title="Command palette"
            description="Navigate the workbench."
            trigger={
              <Button
                ref={commandTrigger}
                variant="ghost"
                size="icon"
                aria-label="Open command palette"
                aria-keyshortcuts={
                  shortcuts.palette
                    ? `${shortcuts.palette.replace("Mod", "Control")} ${shortcuts.palette.replace("Mod", "Meta")}`
                    : undefined
                }
                title="Command palette"
              >
                <Search />
              </Button>
            }
          >
            <nav className="menu-links" aria-label="Workbench commands">
              {views.map((key) => {
                const { title, path, icon: Icon } = navigation[key]
                return (
                  <Dialog.Close key={key} render={<Link href={path} />}>
                    <Icon aria-hidden="true" />
                    {title}
                  </Dialog.Close>
                )
              })}
            </nav>
          </GlassDialog>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="theme-toggle"
            aria-label="Toggle theme"
            title="Toggle theme"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
          >
            <Sun className="hidden dark:block" />
            <Moon className="dark:hidden" />
          </Button>
          <span className="compact-navigation">
            <GlassDialog
              title="Navigation"
              description="UniMQ workbench"
              trigger={
                <Button variant="ghost">
                  <Menu data-icon="inline-start" />
                  Menu
                </Button>
              }
            >
              <nav className="menu-links" aria-label="Main navigation">
                {views.map((key) => {
                  const { title, path, icon: Icon } = navigation[key]
                  return (
                    <Dialog.Close
                      key={key}
                      render={
                        <Link
                          href={path}
                          aria-current={view === key ? "page" : undefined}
                        />
                      }
                    >
                      <Icon aria-hidden="true" />
                      {title}
                    </Dialog.Close>
                  )
                })}
              </nav>
            </GlassDialog>
          </span>
        </div>
      </header>
      <nav className="app-nav" aria-label="Main navigation">
        {views.map((key) => {
          const { title, path, icon: Icon } = navigation[key]
          return (
            <Link
              href={path}
              key={key}
              aria-current={view === key ? "page" : undefined}
              title={title}
            >
              <Icon aria-hidden="true" />
              <span>{title}</span>
            </Link>
          )
        })}
      </nav>
      <main id="main-content" className="app-main" tabIndex={-1}>
        {children}
      </main>
      <footer className="app-footer">
        <span>
          <RadioIndicator />
          MQTT Workbench
        </span>
        <span>Local runtime</span>
      </footer>
    </div>
  )
}

function RadioIndicator() {
  return <span className="footer-dot" aria-hidden="true" />
}
