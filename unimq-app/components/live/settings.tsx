"use client"

import Link from "next/link"
import { useTheme } from "next-themes"
import { useActionState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { commands, type Shortcuts } from "@/lib/shortcuts"
import { api, errorText } from "./api"

export function WorkspaceSettings({
  profiles,
  initialTheme,
  initialWorkspaces,
  initialShortcuts,
}: {
  profiles: { id: string; name: string }[]
  initialTheme: string
  initialShortcuts: Shortcuts
  initialWorkspaces: {
    id: string
    name: string
    activeProfile: string | null
    profileCount: number
  }[]
}) {
  const router = useRouter()
  const { setTheme } = useTheme()
  const [status, submit, pending] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        const theme = String(fields.get("theme"))
        await api("/settings", {
          method: "PUT",
          body: JSON.stringify({ theme }),
        })
        setTheme(theme)
        return "Theme saved"
      } catch (error) {
        return errorText(error)
      }
    },
    ""
  )
  const [shortcutStatus, saveShortcuts, savingShortcuts] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        const bindings = Object.fromEntries(
          Object.keys(commands).map((command) => [
            command,
            fields.get(command) || null,
          ])
        )
        await api("/settings/shortcuts", {
          method: "PUT",
          body: JSON.stringify(bindings),
        })
        window.dispatchEvent(new Event("unimq-shortcuts"))
        return "Shortcuts saved"
      } catch (error) {
        return errorText(error)
      }
    },
    ""
  )
  const [workspaceStatus, createWorkspace, saving] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        const profiles = fields.getAll("profiles").map(String)
        await api("/workspaces", {
          method: "POST",
          body: JSON.stringify({
            name: fields.get("name"),
            profiles,
            activeProfile: profiles[0],
          }),
        })
        router.refresh()
        return "Workspace saved"
      } catch (error) {
        return errorText(error)
      }
    },
    ""
  )
  return (
    <div className="form-stack">
      <form className="glass-card live-panel form-stack" action={submit}>
        <h2>Appearance</h2>
        <label>
          Theme
          <select defaultValue={initialTheme} name="theme">
            <option value="system">System</option>
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </label>
        <Button type="submit" disabled={pending}>
          Save appearance
        </Button>
        {status && <p role="status">{status}</p>}
      </form>
      <form className="glass-card live-panel form-stack" action={saveShortcuts}>
        <h2>Keyboard shortcuts</h2>
        {Object.entries(commands).map(([command, label]) => (
          <label key={command}>
            {label}
            <select
              name={command}
              defaultValue={initialShortcuts[command as keyof Shortcuts] ?? ""}
            >
              <option value="">Disabled</option>
              <option value="Mod+K">Ctrl or ⌘ + K</option>
              {Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ").map((letter) => (
                <option key={letter} value={`Mod+Shift+${letter}`}>
                  Ctrl or ⌘ + Shift + {letter}
                </option>
              ))}
            </select>
          </label>
        ))}
        <Button type="submit" disabled={savingShortcuts}>
          Save shortcuts
        </Button>
        {shortcutStatus && <p role="status">{shortcutStatus}</p>}
      </form>
      <form
        className="glass-card live-panel form-stack"
        action={createWorkspace}
      >
        <h2>New workspace</h2>
        <label>
          Name
          <input name="name" required maxLength={256} />
        </label>
        <fieldset>
          <legend>Broker profiles</legend>
          {profiles.map((profile) => (
            <label className="checkbox-field" key={profile.id}>
              <input type="checkbox" value={profile.id} name="profiles" />{" "}
              {profile.name}
            </label>
          ))}
        </fieldset>
        <Button type="submit" disabled={saving}>
          Save workspace
        </Button>
        {workspaceStatus && <p role="status">{workspaceStatus}</p>}
      </form>
      {initialWorkspaces.length > 0 && (
        <ul className="glass-card plain-list live-panel">
          {initialWorkspaces.map((workspace) => (
            <li key={workspace.id}>
              <strong>{workspace.name}</strong>
              <span className="muted">
                {workspace.profileCount} broker profiles
              </span>
              {workspace.activeProfile && (
                <Link
                  className="text-link"
                  href={`/workbench/${workspace.activeProfile}`}
                >
                  Open workbench
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
