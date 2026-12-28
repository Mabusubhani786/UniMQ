"use client"

import {
  ArrowRight,
  Cable,
  Copy,
  Folder,
  FolderPlus,
  Lock,
  Pencil,
  PlugZap,
  Plus,
  Search,
  SearchX,
  Server,
  ShieldCheck,
  Trash2,
} from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Empty as EmptyState,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { brokerTransports } from "@/lib/broker-endpoint"
import { Label } from "@/components/ui/label"
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { SubmitButton } from "@/components/ui/submit-button"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/ui/password-input"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { TruncatedText } from "@/components/ui/truncated-text"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  startTransition,
  useActionState,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react"
import { GlassDialog } from "@/components/workbench/ui"
import { WorkspaceCombobox } from "@/components/workbench/workspace-combobox"
import { actionFailure, actionSuccess, api, openProfileConnection } from "./api"
import type { Profile } from "./types"

async function fileText(value: FormDataEntryValue | null) {
  if (!(value instanceof File) || !value.size) return
  if (value.size > 512 * 1024)
    throw new Error("Certificate or key file exceeds 512 KiB")
  return value.text()
}

async function fileBase64(value: FormDataEntryValue | null) {
  if (!(value instanceof File) || !value.size) return
  if (value.size > 384 * 1024)
    throw new Error("Certificate bundle exceeds 384 KiB")
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "")
    reader.onerror = () =>
      reject(new Error("Unable to read the certificate file"))
    reader.readAsDataURL(value)
  })
}

async function connectionCredentials(fields: FormData) {
  return {
    cert: await fileText(fields.get("cert")),
    key: await fileText(fields.get("key")),
    pfx: await fileBase64(fields.get("pfx")),
    passphrase: fields.get("passphrase") || undefined,
  }
}

function ClientCertificateFields() {
  const id = useId()
  return (
    <Collapsible className="form-details">
      <CollapsibleTrigger
        render={<Button type="button" variant="ghost" size="sm" />}
      >
        <Lock data-icon="inline-start" />
        Client certificates
      </CollapsibleTrigger>
      <CollapsibleContent keepMounted>
        <FieldGroup>
          <Field>
            <FieldLabel>
              Client certificate (.pem or .crt){" "}
              <Input name="cert" type="file" accept=".pem,.crt" />
            </FieldLabel>
          </Field>
          <Field>
            <FieldLabel>
              Private key (.pem or .key){" "}
              <Input name="key" type="file" accept=".pem,.key" />
            </FieldLabel>
          </Field>
          <Field>
            <FieldLabel>
              Or a PKCS#12 bundle (.p12 or .pfx){" "}
              <Input name="pfx" type="file" accept=".p12,.pfx" />
            </FieldLabel>
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-passphrase`}>Passphrase</FieldLabel>
            <PasswordInput
              id={`${id}-passphrase`}
              name="passphrase"
              placeholder="Enter the key or bundle passphrase"
              secretLabel="passphrase"
              autoComplete="off"
            />
          </Field>
        </FieldGroup>
      </CollapsibleContent>
    </Collapsible>
  )
}

function plaintextTarget({
  host,
  port,
  transport,
  websocketPath,
  username,
}: Pick<
  Profile,
  "host" | "port" | "transport" | "websocketPath" | "username"
>) {
  return JSON.stringify([host, port, transport, websocketPath, username])
}

function BrokerCombobox<T extends string>({
  id,
  placeholder,
  options,
  value,
  onChange,
}: {
  id: string
  placeholder: string
  options: T[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <Combobox
      items={options}
      value={value}
      onValueChange={(option) => {
        if (option !== null) onChange(option)
      }}
    >
      <ComboboxInput id={id} placeholder={placeholder} className="w-full min-w-0" />
      <ComboboxContent>
        <ComboboxEmpty>No matching options</ComboboxEmpty>
        <ComboboxList>
          {(option: T) => (
            <ComboboxItem key={option} value={option} className="text-xs">
              {option}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

function ConnectionSecurity({
  secure,
  onChange,
  disabled,
  encryptionRef,
  compact = false,
}: {
  secure: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
  encryptionRef?: Ref<HTMLElement>
  compact?: boolean
}) {
  const id = useId()

  return (
    <div className="connection-security" data-compact={compact}>
      <div className="connection-security-row">
        <span className="grid size-7 place-items-center rounded-md bg-secondary text-secondary-foreground">
          <Lock size={14} aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <Label
            className="relative z-10 text-xs leading-tight"
            id={`${id}-encryption-label`}
            htmlFor={`${id}-encryption`}
          >
            Encryption (TLS)
          </Label>
          <p className="text-[11px] leading-tight text-muted-foreground">
            {compact ? (secure ? "TLS on" : "TLS off") : "Protects data in transit"}
          </p>
        </div>
        <Tooltip>
          <TooltipTrigger
            delay={200}
            render={<span className="relative z-10 inline-flex h-5 items-center" />}
          >
            <Switch
              ref={encryptionRef}
              id={`${id}-encryption`}
              aria-labelledby={`${id}-encryption-label`}
              size="sm"
              checked={secure}
              disabled={disabled}
              onCheckedChange={onChange}
            />
          </TooltipTrigger>
          <TooltipContent>{secure ? "On" : "Off"}</TooltipContent>
        </Tooltip>
      </div>
      <div className="connection-security-row">
        <span className="grid size-7 place-items-center rounded-md bg-secondary text-secondary-foreground">
          <ShieldCheck size={14} aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <span
            id={`${id}-verification-label`}
            className="block text-xs font-medium leading-tight"
          >
            Validate certificate
          </span>
          <p
            id={`${id}-verification-note`}
            className="text-[11px] leading-tight text-muted-foreground"
          >
            Required whenever TLS is on.
          </p>
        </div>
        <Tooltip>
          <TooltipTrigger
            delay={200}
            render={<span className="relative z-10 inline-flex h-5 items-center" />}
          >
            <Switch
              size="sm"
              checked
              disabled
              aria-labelledby={`${id}-verification-label`}
              aria-describedby={`${id}-verification-note`}
            />
          </TooltipTrigger>
          <TooltipContent>Required whenever TLS is on</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

function ConnectionDialog({
  title,
  description,
  open,
  onOpenChange,
  trigger,
  finalFocus,
  children,
}: {
  title: string
  description: string
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger?: ReactElement
  finalFocus?: ComponentProps<typeof DialogContent>["finalFocus"]
  children: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogContent className="connection-dialog connection-theme" finalFocus={finalFocus}>
        <DialogHeader className="connection-dialog-heading">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="text-xs">
            {description}
          </DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

type ConnectionPreset = { name: string; port?: string; secure: boolean; host?: string }

export function ProfileForm({
  profile,
  workspaceId,
  onSaved,
  initialSecure,
  browser = false,
  preset,
}: {
  profile?: Profile
  workspaceId?: string
  onSaved?: () => void
  initialSecure?: boolean
  browser?: boolean
  preset?: ConnectionPreset
}) {
  const router = useRouter()
  const initial = brokerTransports[profile?.transport ?? "tcp"]
  const [websocket, setWebsocket] = useState<boolean>(initial.websocket)
  const [secure, setSecure] = useState(initialSecure ?? preset?.secure ?? initial.secure)
  const transport = websocket ? (secure ? "wss" : "ws") : secure ? "tls" : "tcp"
  const [port, setPort] = useState<string | undefined>(
    profile ? String(profile.port) : preset?.port
  )
  const [name, setName] = useState(profile?.name ?? preset?.name ?? "")
  const [host, setHost] = useState(profile?.host ?? preset?.host ?? "")
  const [username, setUsername] = useState(profile?.username ?? "")
  const [password, setPassword] = useState("")
  const approvedTarget = profile?.allowPlaintext ? plaintextTarget(profile) : null
  const [mqttVersion, setMqttVersion] = useState(profile?.protocol ?? "3.1.1")
  const [websocketPath, setWebsocketPath] = useState(
    profile?.websocketPath ?? "/mqtt"
  )
  const targetHost = host
    .trim()
    .replace(/^\[|\]$/g, "")
    .toLowerCase()
  const targetPort = Number(port ?? brokerTransports[transport].defaultPort)
  const endpoint = plaintextTarget({
    transport,
    host: targetHost,
    port: targetPort,
    websocketPath: websocket ? websocketPath || "/mqtt" : null,
    username: username || null,
  })
  const hasSavedPassword = profile?.hasSavedPassword && plaintextTarget(profile) === endpoint
  const needsPlaintextApproval = !secure && approvedTarget !== endpoint
  const [result, submit, pending] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        const operation = fields.get("operation")
        const connect = !browser &&
          (operation === "save-connect" || operation === "connect-plaintext")
        const allowPlaintext =
          !secure &&
          (!needsPlaintextApproval ||
            operation === "save-plaintext" ||
            operation === "connect-plaintext")
        const target = profile && { id: profile.id, revision: profile.revision }
        const ca = secure ? fields.get("ca") : null
        const caText = await fileText(ca)
        const pem = caText?.trimStart().startsWith("-----BEGIN")
        const input = {
          name,
          allowPlaintext,
          host: targetHost,
          port: targetPort,
          transport,
          protocol: mqttVersion,
          websocketPath: websocket ? websocketPath || undefined : undefined,
          username: username || undefined,
          caBundle:
            secure && fields.has("resetCa") ? "" : pem ? caText : undefined,
          caDer:
            !fields.has("resetCa") && caText && !pem
              ? await fileBase64(ca)
              : undefined,
        }
        const credentials = connect
          ? await connectionCredentials(fields)
          : undefined
        const saved = await api<Pick<Profile, "id" | "revision">>(
          target ? `/profiles/${target.id}` : "/profiles",
          {
            method: target ? "PUT" : "POST",
            body: JSON.stringify({
              ...input,
              revision: target?.revision,
              workspaceId: !target || connect ? workspaceId : undefined,
              password: password || undefined,
            }),
          }
        )
        if (connect) {
          onSaved?.()
          const { href } = openProfileConnection(saved.id, {
            ...credentials,
            allowPlaintext,
            revision: saved.revision,
          })
          router.push(href)
          return ""
        }
        actionSuccess("Broker profile saved", name)
        onSaved?.()
        router.refresh()
        return ""
      } catch (error) {
        return actionFailure("Couldn’t save broker profile", error)
      }
    },
    ""
  )

  return (
    <form className="connection-dialog-form" action={submit}>
      <FieldGroup className="form-stack connection-dialog-body">
        <Field>
          <FieldLabel htmlFor="broker-name">Connection name</FieldLabel>
          <Input
            id="broker-name"
            placeholder="e.g. Production Broker"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={256}
          />
        </Field>
        <FieldGroup className="connection-fields">
          <Field>
            <FieldLabel htmlFor="broker-protocol">Transport</FieldLabel>
            <BrokerCombobox
              id="broker-protocol"
              placeholder="Select a transport"
              options={["MQTT", "WS"]}
              value={websocket ? "WS" : "MQTT"}
              onChange={(option) => setWebsocket(option === "WS")}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="broker-version">MQTT version</FieldLabel>
            <BrokerCombobox
              id="broker-version"
              placeholder="Select an MQTT version"
              options={["3.1.1", "5.0"]}
              value={mqttVersion}
              onChange={setMqttVersion}
            />
          </Field>
        </FieldGroup>
        <FieldGroup className="connection-fields connection-endpoint-fields">
          <Field>
            <FieldLabel htmlFor="broker-host">Host</FieldLabel>
            <Input
              id="broker-host"
              value={host}
              onChange={(event) => setHost(event.target.value)}
              placeholder="broker.example.com"
              required
              maxLength={255}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="broker-port">Port</FieldLabel>
            <Input
              id="broker-port"
              type="number"
              placeholder={String(brokerTransports[transport].defaultPort)}
              min={1}
              max={65535}
              required
              value={port ?? brokerTransports[transport].defaultPort}
              onChange={(event) => setPort(event.target.value)}
            />
          </Field>
        </FieldGroup>
        {websocket && (
          <Field>
            <FieldLabel htmlFor="broker-path">WebSocket path</FieldLabel>
            <Input
              id="broker-path"
              value={websocketPath}
              onChange={(event) => setWebsocketPath(event.target.value)}
              placeholder="/mqtt"
            />
          </Field>
        )}
        <FieldGroup className="connection-fields">
          <Field>
            <FieldLabel htmlFor="broker-username">Username</FieldLabel>
            <Input
              id="broker-username"
              placeholder="Enter broker username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="off"
            />
          </Field>
          {!browser && (
            <Field>
              <FieldLabel htmlFor="broker-password">Password</FieldLabel>
              <PasswordInput
                id="broker-password"
                name="password"
                autoComplete="off"
                value={password}
                placeholder={
                  hasSavedPassword ? "Saved password" : "Enter broker password"
                }
                onChange={(event) => setPassword(event.target.value)}
              />
              <FieldDescription className="text-xs">
                {hasSavedPassword
                  ? "Leave blank to reuse the saved password."
                  : "UniMQ saves this password in your system credential store."}
              </FieldDescription>
            </Field>
          )}
        </FieldGroup>
        <ConnectionSecurity secure={secure} onChange={setSecure} />
        {needsPlaintextApproval && (
          <Alert className="connection-warning">
            <AlertDescription>TLS is off. Broker credentials and messages travel unencrypted.</AlertDescription>
          </Alert>
        )}
        {secure && !browser && (
          <FieldGroup className="border-t pt-3">
            <Field>
              <FieldLabel htmlFor="broker-ca">Server CA certificate</FieldLabel>
              <Input
                id="broker-ca"
                name="ca"
                type="file"
                accept=".pem,.crt,.cer,.der"
              />
              <FieldDescription>
                Upload a private CA certificate or use the system trust store.
              </FieldDescription>
            </Field>
            {profile?.customCa && (
              <Label className="checkbox-field">
                <Checkbox name="resetCa" />
                Restore system trust
              </Label>
            )}
            <ClientCertificateFields />
          </FieldGroup>
        )}
        {result && (
          <Alert variant="destructive">
            <AlertDescription>{result}</AlertDescription>
          </Alert>
        )}
      </FieldGroup>
      <DialogFooter className="connection-dialog-footer">
        <DialogClose render={<Button variant="ghost" disabled={pending} />}>
          Cancel
        </DialogClose>
        <SubmitButton
          name="operation"
          value={needsPlaintextApproval ? "save-plaintext" : "save"}
          variant={browser ? "default" : "outline"}
          disabled={pending}
        >
          {needsPlaintextApproval ? "Save without TLS" : "Save connection"}
        </SubmitButton>
        {!browser && (
          <SubmitButton
            name="operation"
            value={needsPlaintextApproval ? "connect-plaintext" : "save-connect"}
            disabled={pending}
          >
            {needsPlaintextApproval
              ? "Connect without TLS"
              : "Save & Connect"}
          </SubmitButton>
        )}
      </DialogFooter>
    </form>
  )
}

export function NewProfile({
  workspaceId,
  workspaceName,
  browser = false,
  trigger,
  preset,
}: {
  workspaceId: string
  workspaceName: string
  browser?: boolean
  trigger?: ReactElement
  preset?: ConnectionPreset
}) {
  const [open, setOpen] = useState(false)

  return (
    <ConnectionDialog
      open={open}
      onOpenChange={setOpen}
      title="New connection"
      description={`Add a broker to ${workspaceName}.`}
      trigger={
        trigger ?? <Button>
          <Plus data-icon="inline-start" />
          Add connection
        </Button>
      }
    >
      <ProfileForm workspaceId={workspaceId} onSaved={() => setOpen(false)} browser={browser} preset={preset} />
    </ConnectionDialog>
  )
}

const connectionPresets: ConnectionPreset[] = [
  { name: "Custom broker", secure: true },
  { name: "EMQX Cloud", port: "8883", secure: true },
  { name: "HiveMQ Edge", host: "localhost", port: "1883", secure: false },
]

export function WorkspaceConnections({
  workspace,
  profiles,
  browser = false,
}: {
  workspace: { id: string; name: string }
  profiles: Profile[]
  browser?: boolean
}) {
  const [search, setSearch] = useState("")
  const query = search.trim().toLowerCase()
  const matches = profiles.filter(({ name, host, port }) =>
    [name, `${host}:${port}`].some((value) =>
      value.toLowerCase().includes(query)
    )
  )
  const newProfile = { workspaceId: workspace.id, workspaceName: workspace.name, browser }

  return (
    <div className="connections-content">
      <div className="workspace-profile-toolbar">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-semibold tracking-tight">Connections</h2>
            <Badge variant="outline" className="font-mono text-muted-foreground">
              {profiles.length} {profiles.length === 1 ? "broker" : "brokers"}
            </Badge>
          </div>
        </div>
        <div className="connection-toolbar-actions">
          <div className="relative min-w-0">
            <Search aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Search connections"
              placeholder="Search connections"
              className="pl-9"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              disabled={!profiles.length}
            />
          </div>
          <NewProfile {...newProfile} />
        </div>
      </div>
      {matches.length ? (
        <div className="connection-card-grid">
          {matches.map((profile) => (
            <ProfileCard
              key={profile.id}
              profile={profile}
              workspaceId={workspace.id}
              browser={browser}
            />
          ))}
        </div>
      ) : profiles.length ? (
        <EmptyState className="empty-state" role="status">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchX aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>No matching connections</EmptyTitle>
          </EmptyHeader>
        </EmptyState>
      ) : (
        <EmptyState className="connection-empty">
          <EmptyHeader className="max-w-md">
            <EmptyMedia variant="icon" className="text-primary"><Cable aria-hidden="true" /></EmptyMedia>
            <EmptyTitle>No saved connections yet</EmptyTitle>
            <EmptyDescription>
              Add an MQTT broker to <strong className="text-foreground">{workspace.name}</strong> to publish, subscribe, and monitor topics.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="max-w-none">
            <NewProfile {...newProfile} trigger={
              <Button>
                <Plus data-icon="inline-start" />
                Add your first broker
              </Button>
            } />
            <div className="connection-templates w-full border-t">
              <p className="mb-3 text-xs font-medium text-muted-foreground">Broker templates</p>
              <div className="grid gap-2 min-[620px]:grid-cols-3">
                {connectionPresets.map((preset) => (
                  <NewProfile key={preset.name} {...newProfile} preset={preset} trigger={
                    <Button variant="outline" className="h-auto min-h-14 flex-col items-start gap-1 px-3 py-2 text-left">
                      {preset.name}
                      <span className="font-mono text-xs text-muted-foreground">
                        {preset.secure ? "TLS" : "MQTT"}{" "}
                        {preset.port ?? brokerTransports[preset.secure ? "tls" : "tcp"].defaultPort}
                      </span>
                    </Button>
                  } />
                ))}
              </div>
            </div>
          </EmptyContent>
        </EmptyState>
      )}
    </div>
  )
}

export function WorkspaceControls({
  active,
  records,
  existing,
}: {
  active?: string
  records: { id: string; name: string }[]
  existing: { id: string; name: string }[]
}) {
  const router = useRouter()
  const [creating, setCreating] = useState(false)
  const firstWorkspace = records.length === 0
  const [name, setName] = useState("")
  const nameInput = useRef<HTMLInputElement>(null)
  const previewName = name.trim() || "My workspace"
  const [error, change, pending] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        let id = fields.get("workspace")
        if (!id) {
          const name = String(fields.get("name") ?? "").trim()
          const profiles = fields.has("includeProfiles")
            ? existing.map(({ id }) => id)
            : []
          const workspace = await api<{ id: string }>("/workspaces", {
            method: "POST",
            body: JSON.stringify({
              name,
              profiles,
              activeProfile: profiles[0],
            }),
          })
          id = workspace.id
        }
        await api(`/workspaces/${encodeURIComponent(String(id))}/open`, {
          method: "POST",
        })
        actionSuccess("Workspace opened")
        setCreating(false)
        router.refresh()
        return ""
      } catch (error) {
        return actionFailure(
          fields.has("workspace")
            ? "Couldn’t open workspace"
            : "Couldn’t create workspace",
          error
        )
      }
    },
    ""
  )
  const form = (
    <form className="form-stack w-full text-left" action={change}>
      <Field>
        <div className="flex min-w-0 items-center gap-3">
          <FieldLabel htmlFor="workspace-name" className="shrink-0">Workspace name</FieldLabel>
          {!firstWorkspace && (
            <span className="ml-auto truncate font-mono text-[11px] text-muted-foreground" title={previewName}>
              {previewName}
            </span>
          )}
        </div>
        <div className="relative">
          <Folder
            className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id="workspace-name"
            name="name"
            required
            maxLength={256}
            ref={nameInput}
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            placeholder="e.g. Production Telemetry"
            className="pl-9"
          />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">{firstWorkspace ? "Suggestions" : "Quick presets"}</span>
          {["Staging Brokers", "Production IoT"].map((suggestion) => (
            <Button
              key={suggestion}
              type="button"
              disabled={pending}
              variant="outline"
              className="rounded-md"
              onClick={() => {
                setName(suggestion)
                nameInput.current?.focus()
              }}
            >
              {suggestion}
            </Button>
          ))}
        </div>
      </Field>
      {existing.length > 0 ? (
        <Label className={firstWorkspace ? "checkbox-field" : "checkbox-field workspace-dialog-note"}>
          <Checkbox name="includeProfiles" disabled={pending} />
          Include existing unassigned connections
        </Label>
      ) : !firstWorkspace && (
        <p className="workspace-dialog-note flex items-center gap-2 text-xs text-muted-foreground">
          <Cable className="size-4 shrink-0 text-primary" aria-hidden="true" />
          You can add broker connections after creating the workspace.
        </p>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {firstWorkspace ? (
        <>
          <SubmitButton disabled={pending} className="workspace-onboarding-submit">
            Create workspace
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </SubmitButton>
          <p className="text-center text-xs text-muted-foreground">
            Press <kbd className="rounded-sm border bg-background px-1 py-0.5 font-mono">Enter</kbd> to create and continue to Connections.
          </p>
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <span className="text-xs text-muted-foreground">
            Press <kbd className="rounded-sm border bg-background px-1 py-0.5 font-mono">Enter</kbd> to create
          </span>
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <DialogClose render={<Button variant="outline" disabled={pending} />}>Cancel</DialogClose>
            <SubmitButton disabled={pending}>
              Create workspace
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </SubmitButton>
          </div>
        </div>
      )}
    </form>
  )
  if (firstWorkspace) {
    return (
      <div className="workspace-onboarding-card">
        <div className="workspace-onboarding-form">
          <p className="workspace-setup-step">Step 1 of 2 · Workspace setup</p>
          <h2 className="mt-4 text-3xl leading-tight font-semibold tracking-tight">
            Create your first workspace
          </h2>
          <p className="mt-2 mb-7 leading-relaxed text-muted-foreground">
            Group your MQTT broker connections by project or environment.
          </p>
          {form}
        </div>
        <aside className="workspace-onboarding-preview" aria-label="Workspace preview">
          <h3 className="mb-4 text-xs font-medium tracking-wider text-muted-foreground uppercase">
            Workspace preview
          </h3>
          <div className="workspace-preview-card">
            <div className="flex min-w-0 items-center gap-3 border-b pb-3">
              <span className="workspace-preview-avatar" aria-hidden="true">
                {Array.from(previewName)[0]?.toLocaleUpperCase()}
              </span>
              <p className="min-w-0 truncate text-base font-semibold" title={previewName}>
                {previewName}
              </p>
            </div>
            <p className="mt-4 mb-2 text-xs font-medium text-muted-foreground">
              Example broker connections
            </p>
            <ul className="space-y-2">
              {[
                ["mqtts://telemetry.example", "MQTT 5 · TLS"],
                ["wss://staging.example/mqtt", "MQTT 5 · Secure WebSocket"],
                ["mqtt://localhost:1883", "MQTT 3.1.1"],
              ].map(([endpoint, protocol]) => (
                <li key={endpoint} className="workspace-preview-broker">
                  <Cable className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-mono text-xs break-all">{endpoint}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{protocol}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    )
  }

  return (
    <div className="workspace-connection-controls">
      {(records.length > 1 || (!active && records.length > 0)) && (
        <WorkspaceCombobox
          records={records}
          active={active}
          pending={pending}
          onSelect={(id) => {
            const fields = new FormData()
            fields.set("workspace", id)
            startTransition(() => change(fields))
          }}
        />
      )}
      <GlassDialog
        open={creating}
        onOpenChange={(open) => {
          if (open) setName("")
          setCreating(open)
        }}
        title="New workspace"
        description="Group your saved broker connections."
        className="workspace-dialog connection-theme"
        initialFocus={nameInput}
        icon={<span className="workspace-dialog-icon"><FolderPlus aria-hidden="true" /></span>}
        trigger={<Button variant="outline" className="app-header-action" disabled={pending}>New workspace</Button>}
      >
        {form}
      </GlassDialog>
      {error && !creating && <p role="status">{error}</p>}
    </div>
  )
}

const cardIconClass =
  "text-muted-foreground hover:bg-transparent hover:text-foreground aria-expanded:bg-transparent dark:hover:bg-transparent"

export function ProfileCard({
  profile,
  workspaceId,
  browser = false,
}: {
  profile: Profile
  workspaceId: string
  browser?: boolean
}) {
  const router = useRouter()
  const editTrigger = useRef<HTMLElement | null>(null)
  const encryptionSwitch = useRef<HTMLElement>(null)
  const statusLink = useRef<HTMLAnchorElement>(null)
  const [editor, setEditor] = useState<"profile" | "encryption" | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [opening, setOpening] = useState(false)
  const [error, disconnect, disconnecting] = useActionState(async () => {
    try {
      await api(`/profiles/${profile.id}/connection`, { method: "DELETE" })
      actionSuccess("MQTT disconnected", profile.name)
      router.refresh()
      return ""
    } catch (error) {
      return actionFailure("Couldn’t disconnect MQTT", error)
    }
  }, "")
  const [deleteError, remove, deleting] = useActionState(async () => {
    try {
      await api(`/profiles/${profile.id}`, { method: "DELETE" })
      actionSuccess("Broker profile deleted", profile.name)
      setDeleteOpen(false)
      router.refresh()
      return ""
    } catch (error) {
      return actionFailure("Couldn’t delete broker profile", error)
    }
  }, "")
  const state = profile.connection.state
  const disconnected = state === "disconnected"
  const status = state.charAt(0).toUpperCase() + state.slice(1)
  const { secure } = brokerTransports[profile.transport]
  const host = profile.host.includes(":") ? `[${profile.host}]` : profile.host
  const endpoint = `${host}:${profile.port}`
  const workbench = `/workbench/${profile.id}`
  const locked = !disconnected || opening || deleting

  function openConnection(trigger: HTMLElement) {
    if (!disconnected || opening || deleting || disconnecting) return
    if (
      (profile.username && !profile.hasSavedPassword) ||
      (!secure && !profile.allowPlaintext)
    ) {
      editTrigger.current = trigger
      setEditor("profile")
      return
    }

    setOpening(true)
    const { href, result } = openProfileConnection(profile.id)
    router.push(href)
    void result.then(() => setOpening(false))
  }

  return (
    <Card size="sm" role="article" className="connection-card" data-state={browser ? undefined : state}>
      <CardHeader className="connection-card-header">
        <div className="connection-card-identity">
          <span className="connection-card-icon"><Server aria-hidden="true" /></span>
          <div className="grid min-w-0 justify-items-start gap-1">
            <CardTitle className="w-full min-w-0">
              <h3 className="text-sm leading-tight">
                <TruncatedText
                  render={browser ? undefined : (
                    <Link
                      ref={statusLink}
                      href={state === "connected" ? workbench : "/connections"}
                      onNavigate={(event) => {
                        if (state === "connected") return
                        event.preventDefault()
                        if (statusLink.current) void openConnection(statusLink.current)
                      }}
                    />
                  )}
                  text={profile.name}
                  maxCharacters={32}
                />
              </h3>
            </CardTitle>
            <Badge variant="outline" data-state={state} className="connection-card-status">
              <span aria-hidden="true" />
              {browser ? "Saved" : status}
            </Badge>
          </div>
        </div>
        <div className="connection-card-tools">
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={locked}
            aria-label={`Edit ${profile.name}`}
            aria-haspopup="dialog"
            title={
              disconnected ? "Edit profile" : "Disconnect before editing"
            }
            onClick={(event) => {
              editTrigger.current = event.currentTarget
              setEditor("profile")
            }}
          >
            <Pencil aria-hidden="true" />
          </Button>
          <ConnectionDialog
            title={`Delete ${profile.name}?`}
            description="This removes the connection from workspaces and retires its saved password."
            open={deleteOpen}
            onOpenChange={(open) => {
              if (!deleting) setDeleteOpen(open)
            }}
            trigger={
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={locked}
                aria-label={`Delete ${profile.name}`}
                title={
                  disconnected
                    ? "Delete profile"
                    : "Disconnect before deleting"
                }
              >
                <Trash2 aria-hidden="true" />
              </Button>
            }
          >
            <form action={remove} className="connection-dialog-form">
              {deleteError && (
                <div className="connection-dialog-body">
                  <p role="alert">{deleteError}</p>
                </div>
              )}
              <DialogFooter className="connection-dialog-footer">
                <DialogClose
                  render={
                    <Button variant="outline" size="xs" disabled={deleting} />
                  }
                >
                  Cancel
                </DialogClose>
                <SubmitButton
                  variant="destructive"
                  className="destructive-action"
                  size="xs"
                  disabled={deleting}
                >
                  Delete
                </SubmitButton>
              </DialogFooter>
            </form>
          </ConnectionDialog>
        </div>
      </CardHeader>
      <CardContent className="connection-card-details">
        <dl className="connection-card-endpoint">
          <div className="grid min-w-0 gap-0.5">
            <dt className="text-[11px] font-medium text-muted-foreground">Host</dt>
            <dd className="flex min-w-0 items-center gap-1">
              <TruncatedText className="mono relative z-10" text={endpoint} />
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className={`relative z-10 shrink-0 ${cardIconClass}`}
                aria-label="Copy host address"
                title="Copy host address"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(endpoint)
                    actionSuccess("Host address copied")
                  } catch (error) {
                    actionFailure("Couldn’t copy host address", error)
                  }
                }}
              >
                <Copy aria-hidden="true" />
              </Button>
            </dd>
          </div>
          <div className="grid gap-0.5 text-right">
            <dt className="text-[11px] font-medium text-muted-foreground">Protocol</dt>
            <dd className="flex flex-wrap items-center justify-end gap-1">
              <Badge variant="outline" className="mono bg-card">
                MQTT {profile.protocol}
              </Badge>
              {brokerTransports[profile.transport].websocket && <Badge variant="outline">WS</Badge>}
            </dd>
          </div>
        </dl>
        <ConnectionSecurity
          compact
          secure={secure}
          disabled={locked}
          encryptionRef={encryptionSwitch}
          onChange={() => {
            editTrigger.current = encryptionSwitch.current
            setEditor("encryption")
          }}
        />
      </CardContent>
      {!browser && (
        <CardFooter className="connection-card-actions">
          {disconnected ? (
            <Button
              className="w-full"
              disabled={locked}
              aria-busy={opening || undefined}
              onPointerEnter={() => router.prefetch(`${workbench}?connecting=1`)}
              onFocus={() => router.prefetch(`${workbench}?connecting=1`)}
              onClick={(event) => void openConnection(event.currentTarget)}
            >
              {opening ? <Spinner data-icon="inline-start" /> : <PlugZap data-icon="inline-start" aria-hidden="true" />}
              {opening ? "Connecting…" : "Connect"}
            </Button>
          ) : (
            <form action={disconnect} className="grid w-full gap-1">
              <SubmitButton variant="outline" disabled={disconnecting}>
                {state === "connected" ? "Disconnect" : "Cancel connection"}
              </SubmitButton>
              {error && <p role="alert" className="text-xs">{error}</p>}
            </form>
          )}
        </CardFooter>
      )}
      <ConnectionDialog
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) setEditor(null)
        }}
        finalFocus={() => editTrigger.current}
        title={
          editor === "encryption" ? "Change TLS encryption" : "Edit profile"
        }
        description={
          editor !== "encryption"
            ? profile.name
            : profile.hasSavedPassword
              ? "Review the port and re-enter the password for the new transport."
              : "Review the port and credentials before saving the new transport."
        }
      >
        {editor && (
          <ProfileForm
            profile={profile}
            workspaceId={workspaceId}
            initialSecure={editor === "encryption" ? !secure : undefined}
            browser={browser}
            onSaved={() => setEditor(null)}
          />
        )}
      </ConnectionDialog>
    </Card>
  )
}

export function ImportProfile() {
  const router = useRouter()
  const [status, submit, pending] = useActionState(
    async (_: string, fields: FormData) => {
      const file = fields.get("backup")
      if (!(file instanceof File) || !file.size)
        return "Choose a profile backup"
      if (file.size > 600 * 1024) return "The profile backup exceeds 600 KiB"
      try {
        const saved = await api<Profile>("/profiles/import", {
          method: "POST",
          body: await file.text(),
        })
        router.push("/connections")
        router.refresh()
        actionSuccess("Broker profile imported", saved.name)
        return ""
      } catch (error) {
        return actionFailure("Couldn’t import broker profile", error)
      }
    },
    ""
  )
  return (
    <GlassDialog
      title="Import broker profile"
      description="Choose a UniMQ JSON backup to create a new broker profile."
      trigger={<Button variant="outline">Import profile</Button>}
    >
      <form className="form-stack" action={submit}>
        <Label>
          Profile backup
          <Input
            type="file"
            name="backup"
            accept=".json,application/json"
            required
          />
        </Label>
        <SubmitButton disabled={pending}>Import and save</SubmitButton>
        {status && <p role="status">{status}</p>}
      </form>
    </GlassDialog>
  )
}
