"use client"

import {
  Cable,
  Copy,
  Lock,
  Pencil,
  Plus,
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
import { GooeyInput } from "@/components/ui/gooey-input"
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
  cloneElement,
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
import { Empty, GlassDialog } from "@/components/workbench/ui"
import { WorkspaceCombobox } from "@/components/workbench/workspace-combobox"
import { actionFailure, actionSuccess, api } from "./api"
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
    password: fields.get("password") || undefined,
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
              Client certificate{" "}
              <Input name="cert" type="file" accept=".pem,.crt" />
            </FieldLabel>
          </Field>
          <Field>
            <FieldLabel>
              Private key{" "}
              <Input name="key" type="file" accept=".pem,.key" />
            </FieldLabel>
          </Field>
          <Field>
            <FieldLabel>
              Or a PKCS#12 bundle{" "}
              <Input name="pfx" type="file" accept=".p12,.pfx" />
            </FieldLabel>
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-passphrase`}>Passphrase</FieldLabel>
            <PasswordInput
              id={`${id}-passphrase`}
              name="passphrase"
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
  options,
  value,
  onChange,
}: {
  id: string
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
      <ComboboxInput id={id} className="w-full min-w-0" />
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
}: {
  secure: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
  encryptionRef?: Ref<HTMLElement>
}) {
  const id = useId()

  return (
    <div className="divide-y divide-foreground/10 rounded-[12px] border border-foreground/10 bg-card">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-3">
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
            {secure ? "Broker identity check required" : "Applies when TLS is on"}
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
          <TooltipContent>Enabled by policy</TooltipContent>
        </Tooltip>
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-3">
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
            Protects data in transit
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
      <DialogContent className="connection-dialog" finalFocus={finalFocus}>
        <DialogHeader className="px-4 py-3 pr-14">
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

export function ProfileForm({
  profile,
  workspaceId,
  onSaved,
  initialSecure,
  browser = false,
}: {
  profile?: Profile
  workspaceId?: string
  onSaved?: () => void
  initialSecure?: boolean
  browser?: boolean
}) {
  const router = useRouter()
  const initial = brokerTransports[profile?.transport ?? "tcp"]
  const [websocket, setWebsocket] = useState<boolean>(initial.websocket)
  const [secure, setSecure] = useState(initialSecure ?? initial.secure)
  const transport = websocket ? (secure ? "wss" : "ws") : secure ? "tls" : "tcp"
  const [port, setPort] = useState<string | undefined>(
    profile ? String(profile.port) : undefined
  )
  const [name, setName] = useState(profile?.name ?? "")
  const [host, setHost] = useState(profile?.host ?? "")
  const [username, setUsername] = useState(profile?.username ?? "")
  const [password, setPassword] = useState("")
  const [approvedTarget, setApprovedTarget] = useState(() =>
    profile?.allowPlaintext ? plaintextTarget(profile) : null
  )
  const [mqttVersion, setMqttVersion] = useState(profile?.protocol ?? "3.1.1")
  const [websocketPath, setWebsocketPath] = useState(
    profile?.websocketPath ?? "/mqtt"
  )
  const targetHost = host
    .trim()
    .replace(/^\[|\]$/g, "")
    .toLowerCase()
  const targetPort = Number(port ?? brokerTransports[transport].defaultPort)
  const hasSavedPassword =
    profile?.hasSavedPassword && transport === profile.transport
  const endpoint = plaintextTarget({
    transport,
    host: targetHost,
    port: targetPort,
    websocketPath: websocket ? websocketPath || "/mqtt" : null,
    username: username || null,
  })
  const needsPlaintextApproval = !secure && approvedTarget !== endpoint
  const [savedTarget, setSavedTarget] =
    useState<Pick<Profile, "id" | "revision">>()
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
        const target =
          savedTarget ??
          (profile && { id: profile.id, revision: profile.revision })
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
        if (connect) {
          const result = await api<{
            profile: Omit<Profile, "connection">
            error: string | null
          }>("/profiles/save-connect", {
            method: "POST",
            body: JSON.stringify({
              profile: input,
              target,
              workspaceId,
              rememberPassword: Boolean(password),
              credentials: {
                ...(await connectionCredentials(fields)),
                password: password || undefined,
                allowPlaintext,
              },
            }),
          })
          if (result.error) {
            const { id, revision } = result.profile
            setSavedTarget({ id, revision })
            setApprovedTarget(allowPlaintext ? endpoint : null)
            router.refresh()
            return actionFailure(
              "Profile saved. MQTT connection failed",
              result.error
            )
          }
          actionSuccess("MQTT connected", name)
          onSaved?.()
          router.push(`/workbench/${result.profile.id}`)
          router.refresh()
          return ""
        }
        await api(target ? `/profiles/${target.id}` : "/profiles", {
          method: target ? "PUT" : "POST",
          body: JSON.stringify(
            target
              ? {
                  ...input,
                  revision: target.revision,
                  password: password || undefined,
                }
              : { ...input, workspaceId, password: password || undefined }
          ),
        })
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
      <div className="form-stack connection-dialog-body">
        <Field>
          <FieldLabel htmlFor="broker-name">Connection name</FieldLabel>
          <Input
            id="broker-name"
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
              options={["TCP", "WebSocket"]}
              value={websocket ? "WebSocket" : "TCP"}
              onChange={(option) => setWebsocket(option === "WebSocket")}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="broker-version">MQTT version</FieldLabel>
            <BrokerCombobox
              id="broker-version"
              options={["3.1.1", "5.0"]}
              value={mqttVersion}
              onChange={setMqttVersion}
            />
          </Field>
        </FieldGroup>
        <FieldGroup className="connection-fields">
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
              placeholder="Enter your username"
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
                  hasSavedPassword ? "Saved password" : undefined
                }
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
          )}
        </FieldGroup>
        <ConnectionSecurity secure={secure} onChange={setSecure} />
        {needsPlaintextApproval && (
          <FieldDescription>
            TLS is off. Broker credentials and messages travel unencrypted.
          </FieldDescription>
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
      </div>
      <DialogFooter className="connection-dialog-footer">
        <SubmitButton
          name="operation"
          value={needsPlaintextApproval ? "save-plaintext" : "save"}
          variant="outline"
          disabled={pending}
        >
          {needsPlaintextApproval ? "Save without TLS" : "Save"}
        </SubmitButton>
        {!browser && (
          <SubmitButton
            name="operation"
            value={needsPlaintextApproval ? "connect-plaintext" : "save-connect"}
            disabled={pending}
          >
            {needsPlaintextApproval
              ? "Connect without TLS"
              : savedTarget
                ? "Retry connection"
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
}: {
  workspaceId: string
  workspaceName: string
  browser?: boolean
}) {
  const [open, setOpen] = useState(false)

  return (
    <ConnectionDialog
      open={open}
      onOpenChange={setOpen}
      title="New connection"
      description={workspaceName}
      trigger={
        <Button>
          <Plus data-icon="inline-start" />
          Add connection
        </Button>
      }
    >
      <ProfileForm workspaceId={workspaceId} onSaved={() => setOpen(false)} browser={browser} />
    </ConnectionDialog>
  )
}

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

  return (
    <>
      <div className="workspace-profile-toolbar">
        <h2>Connections</h2>
        <div className="flex flex-wrap items-center gap-2">
          <GooeyInput
            placeholder="Search connections"
            collapsedWidth={160}
            value={search}
            onValueChange={setSearch}
            disabled={!profiles.length}
          />
          <NewProfile
            workspaceId={workspace.id}
            workspaceName={workspace.name}
            browser={browser}
          />
        </div>
      </div>
      {matches.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,min(100%,22rem))] gap-3">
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
        <Empty title="No saved connections" icon={Cable}>
          Add a broker to this workspace.
        </Empty>
      )}
    </>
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
        <FieldLabel htmlFor="workspace-name">Workspace name</FieldLabel>
        <Input id="workspace-name" name="name" required maxLength={256} />
      </Field>
      {existing.length > 0 && (
        <Label className="checkbox-field">
          <Checkbox name="includeProfiles" />
          Include existing unassigned connections
        </Label>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <SubmitButton disabled={pending}>Create workspace</SubmitButton>
    </form>
  )
  if (records.length === 0) return form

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
        onOpenChange={setCreating}
        title="New workspace"
        description="Group your saved broker connections."
        trigger={<Button disabled={pending}>New workspace</Button>}
      >
        {form}
      </GlassDialog>
      {error && <p role="status">{error}</p>}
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
  const link = (
    <Link
      ref={statusLink}
      href={state === "connected" ? workbench : "/connections"}
      aria-label={`${status} · Open ${profile.name}`}
      aria-disabled={opening || undefined}
      aria-busy={opening || undefined}
      onNavigate={async (event) => {
        if (opening || deleting || disconnecting) {
          event.preventDefault()
          return
        }
        if (state === "connected") return
        event.preventDefault()
        if (!disconnected) return

        if (
          (profile.username && !profile.hasSavedPassword) ||
          (!secure && !profile.allowPlaintext)
        ) {
          editTrigger.current = statusLink.current
          setEditor("profile")
          return
        }

        setOpening(true)
        try {
          await api(`/profiles/${profile.id}/connect`, {
            method: "POST",
            body: "{}",
          })
          actionSuccess("MQTT connected", profile.name)
          router.push(workbench)
          router.refresh()
        } catch (error) {
          actionFailure("MQTT connection failed", error)
        } finally {
          setOpening(false)
        }
      }}
    />
  )
  const locked = !disconnected || opening || deleting
  return (
    <Card
      size="sm"
      className="relative min-w-0 gap-2 transition-shadow focus-within:ring-ring hover:ring-border data-[size=sm]:[--card-spacing:--spacing(3)]"
    >
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <div className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-md border border-border bg-secondary text-secondary-foreground">
            <Server size={18} aria-hidden="true" />
          </span>
          <div className="grid min-w-0 justify-items-start gap-1.5">
            <CardTitle className="w-full min-w-0">
              <h3 className="text-sm leading-tight">
                <TruncatedText
                  className="relative z-10"
                  render={browser ? undefined : link}
                  text={profile.name}
                  maxCharacters={32}
                />
              </h3>
            </CardTitle>
            <Badge
              variant="outline"
              render={browser ? undefined : cloneElement(link, { ref: null, tabIndex: -1 })}
              data-state={state}
              className={`connection-status h-4 gap-0.5 px-1.5 py-0 text-[10px] leading-none ${browser ? "" : "after:absolute after:inset-0 after:cursor-pointer after:content-['']"}`}
            >
              {opening ? (
                <Spinner aria-hidden="true" />
              ) : (
                <span
                  key={state}
                  aria-hidden="true"
                  className="size-1 rounded-full bg-current motion-safe:animate-pulse motion-safe:[animation-iteration-count:2]"
                />
              )}
              {browser ? "Saved" : status}
            </Badge>
          </div>
        </div>
        <div className="relative z-10 flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon-xs"
            className={cardIconClass}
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
                size="icon-xs"
                className={cardIconClass}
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
      <CardContent className="grid gap-2">
        <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-[12px] border border-foreground/10 bg-muted/60 p-2.5 text-xs">
          <div className="grid min-w-0 gap-1.5">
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
          <div className="grid gap-1.5 border-l border-foreground/10 pl-3">
            <dt className="text-[11px] font-medium text-muted-foreground">Protocol</dt>
            <dd>
              <Badge variant="outline" className="mono bg-card">
                MQTT {profile.protocol}
              </Badge>
            </dd>
          </div>
        </dl>
        <ConnectionSecurity
          secure={secure}
          disabled={locked}
          encryptionRef={encryptionSwitch}
          onChange={() => {
            editTrigger.current = encryptionSwitch.current
            setEditor("encryption")
          }}
        />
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
      </CardContent>
      {!disconnected && (
        <CardFooter className="mt-auto justify-end">
          <form action={disconnect} className="grid gap-1">
            <SubmitButton
              className="relative z-10 justify-self-end"
              variant="outline"
              size="xs"
              disabled={disconnecting}
            >
              {state === "connected" ? "Disconnect" : "Cancel connection"}
            </SubmitButton>
            {error && <p role="alert" className="text-xs">{error}</p>}
          </form>
        </CardFooter>
      )}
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
      description="Import a UniMQ profile backup as a new profile."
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
