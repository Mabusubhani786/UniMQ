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
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { SheetFooter } from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { SettingsCombobox } from "./settings-combobox"
import { Database, FolderOpen } from "lucide-react"
import { Empty } from "@/components/workbench/ui"
import { useTheme } from "next-themes"
import { useActionState, useId, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { commands, type Shortcuts } from "@/lib/shortcuts"
import {
  autoExpandOptions,
  publishTopicPreferences,
  topicOrderOptions,
  type TopicPreferences,
} from "@/lib/topic-preferences"
import { actionFailure, actionSuccess, api } from "./api"

type Appearance = TopicPreferences & { theme: string }

const themeOptions = [
  { value: "system", label: "System" },
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
]
const orderLabels = {
  default: "Default",
  alphabetical: "A–Z",
  messages: "Most messages",
  topics: "Most topics",
}
const shortcutOptions = [
  { value: "", label: "Disabled" },
  { value: "Mod+K", label: "Ctrl or ⌘ + K" },
  ...Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", (letter) => ({
    value: `Mod+Shift+${letter}`,
    label: `Ctrl or ⌘ + Shift + ${letter}`,
  })),
]

function FooterSubmit({
  form,
  busy,
  disabled,
  children,
}: {
  form: string
  busy: boolean
  disabled?: boolean
  children: string
}) {
  return (
    <Button
      type="submit"
      form={form}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
    >
      {busy && <Spinner data-icon="inline-start" aria-hidden="true" />}
      {children}
    </Button>
  )
}

export function WorkspaceSettings({
  profiles,
  initialTheme,
  initialTopicPreferences,
  initialWorkspaces,
  initialShortcuts,
  activeWorkspaceId,
}: {
  profiles: { id: string; name: string }[]
  initialTheme: string
  initialTopicPreferences: TopicPreferences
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
  const id = useId()
  const [tab, setTab] = useState("appearance")
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState(
    activeWorkspaceId ?? null
  )
  const selectedWorkspace = initialWorkspaces.find(
    ({ id }) => id === selectedWorkspaceId
  )
  const [creatingWorkspace, setCreatingWorkspace] = useState(false)
  const [shortcuts, setShortcuts] = useState(initialShortcuts)
  const [appearance, setAppearance] = useState<Appearance>({
    ...initialTopicPreferences,
    theme: initialTheme,
  })
  const [savingAppearance, saveAppearance] = useTransition()

  function updateAppearance(update: Partial<Appearance>) {
    if (savingAppearance) return
    saveAppearance(async () => {
      try {
        const saved = await api<Appearance>("/settings", {
          method: "PUT",
          body: JSON.stringify(update),
        })
        setAppearance(saved)
        if (update.theme !== undefined) setTheme(saved.theme)
        publishTopicPreferences(saved)
        actionSuccess("Appearance saved")
      } catch (error) {
        actionFailure("Couldn’t save appearance", error)
      }
    })
  }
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
        <form id={`${id}-transfer`} action={transfer} className="form-stack">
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
        </form>
        {transferStatus && <p role="status">{transferStatus}</p>}
      </CardContent>
    </Card>
  )
  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(String(value))}
      className="min-h-0 flex-1 gap-0"
    >
      <ScrollArea
        className="min-h-0 flex-1"
        viewportProps={{ "aria-label": "Settings content" }}
      >
        <div className="grid gap-3 p-4">
          <TabsList
            variant="line"
            className="grid w-full grid-cols-3 gap-y-2 group-data-horizontal/tabs:h-auto sm:grid-cols-5 [&>[data-slot=tabs-trigger]]:h-8"
            aria-label="Settings sections"
          >
            <TabsTrigger value="appearance">Appearance</TabsTrigger>
            <TabsTrigger value="workspaces">Workspaces</TabsTrigger>
            <TabsTrigger value="shortcuts">Shortcuts</TabsTrigger>
            <TabsTrigger value="storage">Local storage</TabsTrigger>
            <TabsTrigger value="transfer">Import</TabsTrigger>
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
                    <form
                      id={`${id}-open-workspace`}
                      action={open}
                      className="grid gap-2"
                    >
                      <SettingsCombobox
                        label="Workspace"
                        name="workspace"
                        options={initialWorkspaces.map(({ id, name }) => ({
                          value: id,
                          label: name,
                        }))}
                        value={selectedWorkspaceId}
                        onChange={setSelectedWorkspaceId}
                        disabled={opening}
                      />
                      {selectedWorkspace && (
                        <p className="muted">
                          {selectedWorkspace.profileCount} broker profiles
                          {selectedWorkspace.activeProfile
                            ? ` · Broker: ${profiles.find(({ id }) => id === selectedWorkspace.activeProfile)?.name ?? "Unavailable"}`
                            : ""}
                          {selectedWorkspace.id === activeWorkspaceId &&
                            " · Active"}
                        </p>
                      )}
                      {openStatus && <p role="alert">{openStatus}</p>}
                    </form>
                  ) : (
                    <Empty title="No saved workspaces" icon={FolderOpen}>
                      Save a workspace to group your broker profiles.
                    </Empty>
                  )}
                </CardContent>
              </Card>
              <Collapsible
                open={creatingWorkspace}
                onOpenChange={setCreatingWorkspace}
              >
                <CollapsibleTrigger render={<Button variant="outline" />}>
                  New workspace
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <form
                    className="settings-form form-stack"
                    id={`${id}-create-workspace`}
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
                    {workspaceStatus && <p role="status">{workspaceStatus}</p>}
                  </form>
                </CollapsibleContent>
              </Collapsible>
            </div>
          </TabsContent>
          <TabsContent value="appearance">
            <div
              className="settings-form form-stack"
              aria-busy={savingAppearance || undefined}
            >
              <FieldGroup className="gap-3">
                <SettingsCombobox
                  label="Theme"
                  options={themeOptions}
                  value={appearance.theme}
                  onChange={(theme) => updateAppearance({ theme })}
                  disabled={savingAppearance}
                />
                <SettingsCombobox
                  label="Auto Expand"
                  options={autoExpandOptions.map((option) => ({
                    value: String(option),
                    label:
                      option === 0
                        ? "Off"
                        : option === "all"
                          ? "All branches"
                          : `≤ ${option} ${option === 1 ? "topic" : "topics"}`,
                  }))}
                  value={String(appearance.autoExpand)}
                  onChange={(value) => {
                    const autoExpand = autoExpandOptions.find(
                      (option) => String(option) === value
                    )
                    if (autoExpand !== undefined)
                      updateAppearance({ autoExpand })
                  }}
                  disabled={savingAppearance}
                />
                <SettingsCombobox
                  label="Topic Order"
                  options={topicOrderOptions.map((value) => ({
                    value,
                    label: orderLabels[value],
                  }))}
                  value={appearance.topicOrder}
                  onChange={(value) => {
                    const topicOrder = topicOrderOptions.find(
                      (option) => option === value
                    )
                    if (topicOrder) updateAppearance({ topicOrder })
                  }}
                  disabled={savingAppearance}
                />
              </FieldGroup>
              {savingAppearance && <Spinner aria-label="Saving appearance" />}
            </div>
          </TabsContent>
          <TabsContent value="shortcuts">
            <form
              id={`${id}-shortcuts`}
              className="settings-form form-stack"
              action={saveShortcuts}
            >
              {Object.entries(commands).map(([command, label]) => (
                <SettingsCombobox
                  key={command}
                  label={label}
                  name={command}
                  options={shortcutOptions}
                  value={shortcuts[command as keyof Shortcuts] ?? ""}
                  onChange={(value) =>
                    setShortcuts((current) => ({
                      ...current,
                      [command as keyof Shortcuts]: value || undefined,
                    }))
                  }
                  disabled={savingShortcuts}
                />
              ))}
              {shortcutStatus && <p role="status">{shortcutStatus}</p>}
            </form>
          </TabsContent>
          <TabsContent value="storage">{storage}</TabsContent>
          <TabsContent value="transfer">{configuration}</TabsContent>
        </div>
      </ScrollArea>
      {tab !== "appearance" && tab !== "storage" && (
        <SheetFooter className="shrink-0 border-t px-4 py-3 sm:flex-row sm:justify-end">
          {tab === "workspaces" &&
            (creatingWorkspace ? (
              <FooterSubmit form={`${id}-create-workspace`} busy={saving}>
                Save workspace
              </FooterSubmit>
            ) : (
              <FooterSubmit
                form={`${id}-open-workspace`}
                busy={opening}
                disabled={!selectedWorkspace}
              >
                Open workspace
              </FooterSubmit>
            ))}
          {tab === "shortcuts" && (
            <FooterSubmit form={`${id}-shortcuts`} busy={savingShortcuts}>
              Save shortcuts
            </FooterSubmit>
          )}
          {tab === "transfer" && (
            <FooterSubmit form={`${id}-transfer`} busy={transferring}>
              Import config
            </FooterSubmit>
          )}
        </SheetFooter>
      )}
    </Tabs>
  )
}
