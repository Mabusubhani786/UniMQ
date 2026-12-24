"use client"

import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { FieldGroup, FieldSet, FieldLegend } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"
import { Database, Upload } from "lucide-react"
import { Empty, Status } from "@/components/workbench/ui"
import { useTheme } from "next-themes"
import { useActionState } from "react"
import { useRouter } from "next/navigation"
import { commands, type Shortcuts } from "@/lib/shortcuts"
import { actionFailure, actionSuccess, api } from "./api"

export function WorkspaceSettings({
  profiles,
  initialTheme,
  initialWorkspaces,
  initialShortcuts,
  activeWorkspaceId,
}: {
  profiles: { id: string; name: string }[]
  initialTheme: string
  initialShortcuts: Shortcuts
  activeWorkspaceId?: string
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
        actionSuccess("Theme saved")
        return ""
      } catch (error) {
        return actionFailure("Couldn’t save theme", error)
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
        actionSuccess("Shortcuts saved")
        return ""
      } catch (error) {
        return actionFailure("Couldn’t save shortcuts", error)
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
        actionSuccess("Workspace saved")
        return ""
      } catch (error) {
        return actionFailure("Couldn’t save workspace", error)
      }
    },
    ""
  )
  const [openStatus, open, opening] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        const id = encodeURIComponent(String(fields.get("workspace")))
        await api(`/workspaces/${id}/open`, { method: "POST" })
        actionSuccess("Workspace opened")
        router.push("/connections")
        router.refresh()
        return ""
      } catch (error) {
        return actionFailure("Couldn’t open workspace", error)
      }
    },
    ""
  )
  const [transferStatus, transfer, transferring] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        const file = fields.get("bundle")
        if (!(file instanceof File) || file.size === 0 || file.size > 64 * 1024)
          return "Choose a workspace JSON file under 64 KiB."
        const bundle: unknown = JSON.parse(await file.text())
        if (
          !bundle ||
          typeof bundle !== "object" ||
          !("version" in bundle) ||
          bundle.version !== 1 ||
          !("workspace" in bundle)
        )
          return "Choose a UniMQ workspace configuration (version 1)."
        await api("/workspaces", {
          method: "POST",
          body: JSON.stringify(bundle.workspace),
        })
        router.refresh()
        actionSuccess("Workspace imported")
        return ""
      } catch (error) {
        return actionFailure("Couldn’t import workspace", error)
      }
    },
    ""
  )
  const storage = (
    <Card>
      <CardHeader>
        <CardTitle>Local storage &amp; persistence</CardTitle>
        <CardDescription>
          Workspace configuration on this machine.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Alert>
          <Database />
          <AlertTitle>Local SQLite storage</AlertTitle>
          <AlertDescription>
            UniMQ stores profiles and workspaces locally. Connection passwords
            are supplied when connecting.
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  )
  const configuration = (
    <Card>
      <CardHeader>
        <CardTitle>Workspace configuration bundle</CardTitle>
        <CardDescription>
          Transfers workspace names and broker profile references. The
          destination needs the corresponding profiles. Credentials and payloads
          are excluded.
        </CardDescription>
      </CardHeader>
      <CardContent className="settings-content">
        <form action={transfer} className="form-stack">
          <FieldGroup>
            <Label>
              Import workspace
              <Input
                type="file"
                name="bundle"
                accept="application/json,.json"
                required
              />
            </Label>
          </FieldGroup>
          <Button variant="outline" type="submit" disabled={transferring}>
            <Upload data-icon="inline-start" />
            Import config
          </Button>
        </form>
        {transferStatus && <p role="status">{transferStatus}</p>}
      </CardContent>
    </Card>
  )
  return (
    <div className="form-stack">
      <Tabs
        defaultValue="workspaces"
        orientation="vertical"
        className="settings-layout"
      >
        <TabsList variant="line" aria-label="Settings sections">
          <TabsTrigger value="workspaces">Workspaces</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="shortcuts">Keyboard shortcuts</TabsTrigger>
          <TabsTrigger value="storage">Local storage</TabsTrigger>
          <TabsTrigger value="transfer">Import workspace</TabsTrigger>
        </TabsList>
        <TabsContent value="workspaces">
          <div className="settings-content">
            <Card>
              <CardHeader>
                <CardTitle>Saved workspaces</CardTitle>
                <CardDescription>
                  {initialWorkspaces.length} local workspaces
                </CardDescription>
              </CardHeader>
              <CardContent>
                {initialWorkspaces.length ? (
                  <form action={open}>
                    <ul className="workspace-list">
                      {initialWorkspaces.map((workspace) => (
                        <li key={workspace.id}>
                          <div>
                            <strong>{workspace.name}</strong>{" "}
                            {workspace.id === activeWorkspaceId && (
                              <Status tone="good">Active</Status>
                            )}
                            <p className="muted">
                              {workspace.profileCount} broker profiles
                              {workspace.activeProfile
                                ? ` · Broker: ${profiles.find((profile) => profile.id === workspace.activeProfile)?.name ?? "Unavailable"}`
                                : ""}
                            </p>
                          </div>
                          <Button
                            type="submit"
                            name="workspace"
                            value={workspace.id}
                            variant="outline"
                            disabled={opening}
                          >
                            Open workspace
                          </Button>
                        </li>
                      ))}
                    </ul>
                    {openStatus && <p role="alert">{openStatus}</p>}
                  </form>
                ) : (
                  <Empty title="No saved workspaces">
                    Save a workspace to group your broker profiles.
                  </Empty>
                )}
              </CardContent>
            </Card>
            <Collapsible>
              <CollapsibleTrigger render={<Button variant="outline" />}>
                New workspace
              </CollapsibleTrigger>
              <CollapsibleContent>
                <form
                  className="settings-form form-stack"
                  action={createWorkspace}
                >
                  <Label>
                    Name
                    <Input name="name" required maxLength={256} />
                  </Label>
                  <FieldSet>
                    <FieldLegend>Broker profiles</FieldLegend>
                    {profiles.map((profile) => (
                      <Label className="checkbox-field" key={profile.id}>
                        <Checkbox value={profile.id} name="profiles" />{" "}
                        {profile.name}
                      </Label>
                    ))}
                  </FieldSet>
                  <Button type="submit" disabled={saving}>
                    Save workspace
                  </Button>
                  {workspaceStatus && <p role="status">{workspaceStatus}</p>}
                </form>
              </CollapsibleContent>
            </Collapsible>
            {storage}
            {configuration}
          </div>
        </TabsContent>
        <TabsContent value="appearance">
          {" "}
          <form className="settings-form form-stack" action={submit}>
            <h2>Appearance</h2>
            <Label>
              Theme
              <NativeSelect defaultValue={initialTheme} name="theme">
                <NativeSelectOption value="system">System</NativeSelectOption>
                <NativeSelectOption value="dark">Dark</NativeSelectOption>
                <NativeSelectOption value="light">Light</NativeSelectOption>
              </NativeSelect>
            </Label>
            <Button type="submit" disabled={pending}>
              Save appearance
            </Button>
            {status && <p role="status">{status}</p>}
          </form>
        </TabsContent>
        <TabsContent value="shortcuts">
          {" "}
          <form className="settings-form form-stack" action={saveShortcuts}>
            <h2>Keyboard shortcuts</h2>
            {Object.entries(commands).map(([command, label]) => (
              <Label key={command}>
                {label}
                <NativeSelect
                  name={command}
                  defaultValue={
                    initialShortcuts[command as keyof Shortcuts] ?? ""
                  }
                >
                  <NativeSelectOption value="">Disabled</NativeSelectOption>
                  <NativeSelectOption value="Mod+K">
                    Ctrl or ⌘ + K
                  </NativeSelectOption>
                  {Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ").map((letter) => (
                    <NativeSelectOption
                      key={letter}
                      value={`Mod+Shift+${letter}`}
                    >
                      Ctrl or ⌘ + Shift + {letter}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Label>
            ))}
            <Button type="submit" disabled={savingShortcuts}>
              Save shortcuts
            </Button>
            {shortcutStatus && <p role="status">{shortcutStatus}</p>}
          </form>
        </TabsContent>
        <TabsContent value="storage">{storage}</TabsContent>
        <TabsContent value="transfer">{configuration}</TabsContent>
      </Tabs>
    </div>
  )
}
