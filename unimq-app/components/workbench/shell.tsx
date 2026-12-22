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
import { Connections, Diagnostics, Exports, History, Settings } from "./screens"
import { GlassDialog, Status } from "./ui"
import { Workbench } from "./workbench"
import { views, type View } from "./preview-data"

const navigation = {
  connections: {
    title: "Connections",
    path: "/connections",
    icon: Cable,
    Screen: Connections,
  },
  workbench: {
    title: "Workbench",
    path: "/",
    icon: Terminal,
    Screen: Workbench,
  },
  history: {
    title: "History & Search",
    path: "/history",
    icon: Search,
    Screen: History,
  },
  exports: {
    title: "Exports",
    path: "/exports",
    icon: Download,
    Screen: Exports,
  },
  diagnostics: {
    title: "Diagnostics",
    path: "/diagnostics",
    icon: Activity,
    Screen: Diagnostics,
  },
  settings: {
    title: "Settings",
    path: "/settings",
    icon: Settings2,
    Screen: Settings,
  },
}

export function WorkspaceShell({ view }: { view: View }) {
  const { resolvedTheme, setTheme } = useTheme()
  const Screen = navigation[view].Screen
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
          description="Current preview workspace"
          trigger={
            <Button variant="outline" className="workspace-trigger">
              <Network data-icon="inline-start" />
              Factory Lab
              <ChevronDown data-icon="inline-end" />
            </Button>
          }
        >
          <div className="glass-card workspace-option">
            <div>
              <strong>Factory Lab</strong>
              <p className="muted">Factory broker · Session preview</p>
            </div>
            <Link href="/settings" className="text-link">
              Settings
            </Link>
          </div>
        </GlassDialog>
        <p className="broker-context">
          <strong>Factory broker</strong>
          <span className="mono muted">mqtt.example.test</span>
        </p>
        <div className="header-actions">
          <Status>Preview data</Status>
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
              description="Factory Lab · Preview workspace"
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
        <Screen />
      </main>
      <footer className="app-footer">
        <span>
          <RadioIndicator />
          Factory broker
        </span>
        <span>Session preview</span>
      </footer>
    </div>
  )
}

function RadioIndicator() {
  return <span className="footer-dot" aria-hidden="true" />
}
