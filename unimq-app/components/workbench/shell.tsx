"use client"

import { Dialog } from "@base-ui/react/dialog"
import {
  Cable,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SidebarHeader } from "@/components/ui/sidebar"
import { BrandLogo } from "./brand-logo"
import { BrokerContext, GlassDialog, ScreenHeaderTarget } from "./ui"
import { WorkspaceCombobox } from "./workspace-combobox"
import { usePathname, useRouter } from "next/navigation"
import type { Profile } from "@/components/live/types"
import { actionFailure, actionSuccess, api } from "@/components/live/api"
import { defaultShortcuts, type Command, type Shortcuts } from "@/lib/shortcuts"
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"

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
  const [pageHeader, setPageHeader] = useState<HTMLDivElement | null>(null)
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
  const [commandOpen, setCommandOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuTrigger = useRef<HTMLButtonElement>(null)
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
      actionSuccess("Workspace opened")
      setWorkspaceOpen(false)
      router.push("/connections")
      router.refresh()
    } catch (error) {
      setWorkspaceError(actionFailure("Couldn’t open workspace", error))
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
      if (command === "palette") setCommandOpen(true)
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
        <SidebarHeader className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 p-0">
          <Link href="/">
            <BrandLogo />
          </Link>
          <div className="min-w-0">
            <div className="app-page-header" ref={setPageHeader} />
            {profile && (
              <BrokerContext
                name={profile.name}
                host={profile.host}
                connected={connected}
              />
            )}
          </div>
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger
              render={
                <Button
                  ref={menuTrigger}
                  variant="outline"
                  size="icon-sm"
                  className="rounded-none"
                  aria-label="Open navigation menu"
                  title="Menu"
                />
              }
            >
              <Menu aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-52 rounded-none [&_[role=menuitem]]:rounded-none"
            >
              <DropdownMenuGroup>
                {views.map((key) => {
                  const { title, path, icon: Icon } = navigation[key]
                  return (
                    <DropdownMenuItem
                      key={key}
                      className="aria-[current=page]:bg-accent"
                      render={
                        <Link
                          href={key === "workbench" ? workbenchPath : path}
                          aria-current={view === key ? "page" : undefined}
                          onNavigate={() => setMenuOpen(false)}
                        />
                      }
                    >
                      <Icon aria-hidden="true" />
                      {title}
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => setWorkspaceOpen(true)}>
                  <Network aria-hidden="true" />
                  {context?.active?.name ? (
                    <span className="truncate">
                      Workspace · {context.active.name}
                    </span>
                  ) : (
                    "Workspaces"
                  )}
                </DropdownMenuItem>
                <DropdownMenuItem
                  aria-keyshortcuts={
                    shortcuts.palette
                      ? `${shortcuts.palette.replace("Mod", "Control")} ${shortcuts.palette.replace("Mod", "Meta")}`
                      : undefined
                  }
                  onClick={() => setCommandOpen(true)}
                >
                  <Search aria-hidden="true" />
                  Command palette
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    setTheme(resolvedTheme === "dark" ? "light" : "dark")
                  }
                >
                  <Sun aria-hidden="true" className="hidden dark:block" />
                  <Moon aria-hidden="true" className="dark:hidden" />
                  Toggle theme
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarHeader>
      </header>
      <GlassDialog
        open={workspaceOpen}
        onOpenChange={setWorkspaceOpen}
        finalFocus={menuTrigger}
        title="Workspaces"
        description="Open or manage saved workspaces."
      >
        <div className="form-stack">
          <WorkspaceCombobox
            records={context?.records ?? []}
            active={context?.active?.id}
            pending={opening}
            onSelect={(id) => void openWorkspace(id)}
          />
          {workspaceError && <p role="alert">{workspaceError}</p>}
          <Dialog.Close
            nativeButton={false}
            render={<Link href="/settings" className="text-link" />}
          >
            Manage workspaces
          </Dialog.Close>
        </div>
      </GlassDialog>
      <GlassDialog
        open={commandOpen}
        onOpenChange={setCommandOpen}
        title="Command palette"
        description="Navigate the workbench."
      >
        <nav className="menu-links" aria-label="Workbench commands">
          {views.map((key) => {
            const { title, path, icon: Icon } = navigation[key]
            return (
              <Dialog.Close
                key={key}
                nativeButton={false}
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
      <main id="main-content" className="app-main" tabIndex={-1}>
        <ScopedProfile.Provider value={profile}>
          <ScreenHeaderTarget.Provider value={pageHeader}>
            {children}
          </ScreenHeaderTarget.Provider>
        </ScopedProfile.Provider>
      </main>
    </div>
  )
}
