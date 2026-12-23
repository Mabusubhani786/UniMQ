"use client"

import { Dialog } from "@base-ui/react/dialog"
import {
  Cable,
  Server,
  ChevronDown,
  Menu,
  Moon,
  Network,
  Search,
  Settings2,
  Sun,
  Terminal,
} from "lucide-react"
import Link from "next/link"
import Image from "next/image"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { SidebarMenu, SidebarMenuItem } from "@/components/ui/sidebar"
import { GlassDialog, Status } from "./ui"
import { usePathname, useRouter } from "next/navigation"
import type { Profile } from "@/components/live/types"
import { api } from "@/components/live/api"
import { defaultShortcuts, type Command, type Shortcuts } from "@/lib/shortcuts"
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import wordmark from "@/public/unimq-wordmark.png"
import mark from "@/src-tauri/icons/icon.png"

const navigation = {
  connections: {
    title: "Connections",
    path: "/connections",
    icon: Cable,
  },
  workbench: {
    title: "Workbench",
    path: "/workbench",
    icon: Terminal,
  },
  settings: {
    title: "Settings",
    path: "/settings",
    icon: Settings2,
  },
}

const views = Object.keys(navigation) as (keyof typeof navigation)[]

const ScopedProfile = createContext<Profile | undefined>(undefined)

export function useProfileConnection(profile: Profile) {
  const current = useContext(ScopedProfile)
  return current?.id === profile.id ? current.connection : profile.connection
}

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const profileId =
    pathname.startsWith("/workbench/") || pathname.startsWith("/connections/")
      ? pathname.split("/")[2]
      : undefined
  const [chrome, setChrome] = useState<{
    path: string
    active: { id: string; name: string; activeProfile: string | null } | null
    records: { id: string; name: string }[]
    profile?: Profile
  }>()
  const context = chrome?.path === pathname ? chrome : undefined
  const profile = context?.profile
  const scopedProfileId = profile?.id
  const workbenchProfileId = profileId ?? scopedProfileId
  const workbenchPath = workbenchProfileId
    ? `/workbench/${workbenchProfileId}`
    : navigation.workbench.path
  const connected = profile?.connection.state === "connected"
  const [workspaceError, setWorkspaceError] = useState("")
  const [workspaceOpen, setWorkspaceOpen] = useState(false)
  const [opening, setOpening] = useState(false)
  const view = pathname.startsWith("/workbench/")
    ? "workbench"
    : views.find(
        (key) =>
          navigation[key].path === pathname ||
          pathname.startsWith(navigation[key].path + "/")
      )
  const { resolvedTheme, setTheme } = useTheme()
  const router = useRouter()
  const [shortcuts, setShortcuts] = useState(defaultShortcuts)
  const commandTrigger = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    let controller: AbortController | undefined
    async function load() {
      controller?.abort()
      controller = new AbortController()
      const signal = controller.signal
      try {
        const [workspace, scoped] = await Promise.all([
          api<Pick<NonNullable<typeof chrome>, "active" | "records">>(
            "/workspaces",
            { signal }
          ),
          profileId
            ? api<Profile>(`/profiles/${encodeURIComponent(profileId)}`, {
                signal,
              }).catch(() => undefined)
            : undefined,
        ])
        const id = workspace.active?.activeProfile
        const profile = profileId
          ? scoped
          : id
            ? await api<Profile>(`/profiles/${encodeURIComponent(id)}`, {
                signal,
              }).catch(() => undefined)
            : (
                await api<{ records: Profile[] }>("/profiles", { signal })
              ).records.find(
                ({ connection }) => connection.state === "connected"
              )
        if (!signal.aborted)
          setChrome({ ...workspace, path: pathname, profile })
      } catch {
        // The chrome is secondary to the current page.
      }
    }
    const events = new EventSource("/api/events")
    events.onmessage = () => void load()
    return () => {
      controller?.abort()
      events.close()
    }
  }, [pathname, profileId])

  async function openWorkspace(id: string) {
    setOpening(true)
    setWorkspaceError("")
    try {
      await api(`/workspaces/${encodeURIComponent(id)}/open`, {
        method: "POST",
      })
      setWorkspaceOpen(false)
      router.push("/connections")
      router.refresh()
    } catch (error) {
      setWorkspaceError(
        error instanceof Error ? error.message : "Unable to open workspace"
      )
    } finally {
      setOpening(false)
    }
  }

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
      if (command === "workbench") {
        const target = profileId ?? scopedProfileId
        event.preventDefault()
        router.push(target ? `/workbench/${target}` : navigation.workbench.path)
        return
      }
      event.preventDefault()
      if (command === "palette") commandTrigger.current?.click()
      else router.push(navigation[command].path)
    }
    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  }, [router, shortcuts, profileId, scopedProfileId])

  return (
    <div className="app-shell" data-view={view}>
      <a className="skip-nav" href="#main-content">
        Skip to content
      </a>
      <header className="glass-chrome app-header">
        <Link href="/" className="brand">
          <picture>
            <source media="(max-width: 599px)" srcSet={mark.src} />
            <Image
              src={wordmark}
              alt="UniMQ"
              width={108}
              height={36}
              unoptimized
            />
          </picture>
        </Link>
        <GlassDialog
          open={workspaceOpen}
          onOpenChange={setWorkspaceOpen}
          title="Workspaces"
          description="Open or manage saved workspaces."
          trigger={
            <Button variant="outline" className="workspace-trigger">
              <Network data-icon="inline-start" />
              {context?.active?.name ?? "Workspaces"}
              <ChevronDown data-icon="inline-end" />
            </Button>
          }
        >
          <div className="form-stack">
            {context?.records.map((workspace) => (
              <Button
                key={workspace.id}
                variant="outline"
                disabled={opening}
                onClick={() => void openWorkspace(workspace.id)}
              >
                {workspace.name}
                {workspace.id === context.active?.id && (
                  <Status tone="good">Active</Status>
                )}
              </Button>
            ))}
            {workspaceError && <p role="alert">{workspaceError}</p>}
            <Dialog.Close
              render={<Link href="/settings" className="text-link" />}
            >
              Manage workspaces
            </Dialog.Close>
          </div>
        </GlassDialog>
        <p className="broker-context">
          <Server size={14} aria-hidden="true" />
          <strong>{profile?.name ?? "MQTT Workbench"}</strong>
          <span className="mono muted">{profile?.host ?? "Local runtime"}</span>
        </p>
        <div className="header-actions">
          <Status tone={connected ? "good" : "neutral"}>
            <span className="capitalize">
              {profile?.connection.state ?? "Local"}
            </span>
          </Status>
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
                  <Dialog.Close
                    key={key}
                    render={
                      <Link href={key === "workbench" ? workbenchPath : path} />
                    }
                  >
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
                          href={key === "workbench" ? workbenchPath : path}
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
        <SidebarMenu>
          {views.map((key) => {
            const { title, path, icon: Icon } = navigation[key]
            return (
              <SidebarMenuItem key={key}>
                <Button
                  variant="ghost"
                  nativeButton={false}
                  render={
                    <Link
                      href={key === "workbench" ? workbenchPath : path}
                      aria-current={view === key ? "page" : undefined}
                      title={title}
                    />
                  }
                >
                  <Icon aria-hidden="true" />
                  <span>{title}</span>
                </Button>
              </SidebarMenuItem>
            )
          })}
        </SidebarMenu>
      </nav>
      <main id="main-content" className="app-main" tabIndex={-1}>
        <ScopedProfile.Provider value={profile}>
          {children}
        </ScopedProfile.Provider>
      </main>
      <footer className="app-footer">
        <span>
          <RadioIndicator />
          {profile?.connection.state ?? "MQTT Workbench"}
        </span>
      </footer>
    </div>
  )
}

function RadioIndicator() {
  return <span className="footer-dot" aria-hidden="true" />
}
