"use client"

import { useProfileConnection } from "@/components/workbench/shell"
import { ChevronDown, Lock, Pencil, Settings, Settings2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { brokerTransports } from "@/lib/broker-endpoint"
import { allowsPlaintext, rememberPlaintext } from "@/lib/plaintext-consent"
import { Label } from "@/components/ui/label"
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/ui/password-input"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  startTransition,
  useActionState,
  useId,
  useState,
  useSyncExternalStore,
} from "react"
import { GlassDialog, Status } from "@/components/workbench/ui"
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

export async function connectionCredentials(fields: FormData) {
  return {
    password: fields.get("password") || undefined,
    cert: await fileText(fields.get("cert")),
    key: await fileText(fields.get("key")),
    pfx: await fileBase64(fields.get("pfx")),
    passphrase: fields.get("passphrase") || undefined,
    allowPlaintext: fields.has("allowPlaintext"),
  }
}

function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback)
  return () => window.removeEventListener("storage", callback)
}

export function CredentialFields({
  secure,
  includePassword = true,
  hasSavedPassword = false,
  profile,
}: {
  secure: boolean
  includePassword?: boolean
  hasSavedPassword?: boolean
  profile?: Profile
}) {
  const id = useId()
  const [replacePassword, setReplacePassword] = useState(false)
  const [allowPlaintext, setAllowPlaintext] = useState<boolean>()
  const savedConsent = useSyncExternalStore(
    subscribeToStorage,
    () => Boolean(profile && !secure && allowsPlaintext(profile)),
    () => false
  )
  return (
    <FieldGroup>
      {includePassword && hasSavedPassword && !replacePassword && (
        <Field orientation="horizontal">
          <FieldDescription>Using the saved password.</FieldDescription>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setReplacePassword(true)}
          >
            Change password
          </Button>
        </Field>
      )}
      {includePassword && (!hasSavedPassword || replacePassword) && (
        <Field>
          <FieldLabel htmlFor={`${id}-password`}>Password</FieldLabel>
          <PasswordInput
            id={`${id}-password`}
            name="password"
            autoComplete="off"
          />
        </Field>
      )}
      {!secure && (
        <Label className="checkbox-field">
          <input
            type="checkbox"
            name="allowPlaintext"
            className="size-4 shrink-0 accent-primary"
            checked={allowPlaintext ?? savedConsent}
            onChange={({ currentTarget: { checked } }) => {
              setAllowPlaintext(checked)
              if (profile) rememberPlaintext(profile, checked)
            }}
          />
          Allow unencrypted connections to this broker. The broker credentials
          and messages travel without TLS.
        </Label>
      )}
      {secure && (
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
      )}
    </FieldGroup>
  )
}

export function ProfileForm({
  profile,
  workspaceId,
  onSaved,
}: {
  profile?: Profile
  workspaceId?: string
  onSaved?: () => void
}) {
  const router = useRouter()
  const initial = brokerTransports[profile?.transport ?? "tcp"]
  const [websocket, setWebsocket] = useState<boolean>(initial.websocket)
  const [secure, setSecure] = useState<boolean>(initial.secure)
  const transport = websocket ? (secure ? "wss" : "ws") : secure ? "tls" : "tcp"
  const [port, setPort] = useState<string | undefined>(
    profile ? String(profile.port) : undefined
  )
  const [name, setName] = useState(profile?.name ?? "")
  const [host, setHost] = useState(profile?.host ?? "")
  const [username, setUsername] = useState(profile?.username ?? "")
  const [password, setPassword] = useState("")
  const [allowPlaintext, setAllowPlaintext] = useState(false)
  const [mqttVersion, setMqttVersion] = useState(profile?.protocol ?? "3.1.1")
  const [websocketPath, setWebsocketPath] = useState(
    profile?.websocketPath ?? "/mqtt"
  )
  const [savedTarget, setSavedTarget] =
    useState<Pick<Profile, "id" | "revision">>()
  const [result, submit, pending] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        const target =
          savedTarget ??
          (profile && { id: profile.id, revision: profile.revision })
        const ca = secure ? fields.get("ca") : null
        const caText = await fileText(ca)
        const pem = caText?.trimStart().startsWith("-----BEGIN")
        const input = {
          name,
          host: host.trim().replace(/^\[|\]$/g, ""),
          port: Number(port ?? brokerTransports[transport].defaultPort),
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
        if (fields.get("operation") === "save-connect") {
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
                allowPlaintext: !secure && allowPlaintext,
              },
            }),
          })
          if (!secure) rememberPlaintext(result.profile, allowPlaintext)
          if (result.error) {
            const { id, revision } = result.profile
            setSavedTarget({ id, revision })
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
        const saved = await api<Pick<Profile, "id">>(
          target ? `/profiles/${target.id}` : "/profiles",
          {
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
          }
        )
        actionSuccess("Broker profile saved", name)
        onSaved?.()
        if (!profile) router.push(`/connections/${saved.id}`)
        router.refresh()
        return ""
      } catch (error) {
        return actionFailure("Couldn’t save broker profile", error)
      }
    },
    ""
  )

  return (
    <form className="form-stack connection-form" action={submit}>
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
          <FieldLabel htmlFor="broker-protocol">Protocol</FieldLabel>
          <NativeSelect
            id="broker-protocol"
            value={websocket ? "ws" : "mqtt"}
            onChange={(event) => setWebsocket(event.target.value === "ws")}
          >
            <NativeSelectOption value="mqtt">MQTT</NativeSelectOption>
            <NativeSelectOption value="ws">WS</NativeSelectOption>
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="broker-version">MQTT version</FieldLabel>
          <NativeSelect
            id="broker-version"
            value={mqttVersion}
            onChange={(event) =>
              setMqttVersion(event.target.value === "5.0" ? "5.0" : "3.1.1")
            }
          >
            <NativeSelectOption>3.1.1</NativeSelectOption>
            <NativeSelectOption>5.0</NativeSelectOption>
          </NativeSelect>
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
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="off"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="broker-password">Password</FieldLabel>
          <PasswordInput
            id="broker-password"
            name="password"
            autoComplete="off"
            value={password}
            placeholder={
              profile?.hasSavedPassword ? "Saved password" : undefined
            }
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
      </FieldGroup>
      <Field orientation="horizontal">
        <FieldLabel id="broker-tls-label" htmlFor="broker-tls">
          TLS encryption
        </FieldLabel>
        <Switch
          id="broker-tls"
          aria-labelledby="broker-tls-label"
          checked={secure}
          onCheckedChange={setSecure}
        />
      </Field>
      <Field orientation="horizontal">
        <div className="grow">
          <FieldLabel id="broker-verify-label" htmlFor="broker-verify">
            Verify server certificate
          </FieldLabel>
          <FieldDescription>Required when TLS is on.</FieldDescription>
        </div>
        <Switch
          id="broker-verify"
          aria-labelledby="broker-verify-label"
          checked
          disabled
        />
      </Field>
      {!secure && (
        <Label className="checkbox-field">
          <Checkbox
            checked={allowPlaintext}
            onCheckedChange={setAllowPlaintext}
          />{" "}
          Allow this unencrypted connection
        </Label>
      )}
      {secure && (
        <Collapsible className="connection-advanced">
          <CollapsibleTrigger
            render={<Button variant="ghost" size="sm" type="button" />}
          >
            <Settings2 data-icon="inline-start" />
            Advanced certificates
            <ChevronDown data-icon="inline-end" />
          </CollapsibleTrigger>
          <CollapsibleContent keepMounted className="connection-options">
            <Field>
              <FieldLabel htmlFor="broker-ca">Server CA certificate</FieldLabel>
              <Input
                id="broker-ca"
                name="ca"
                type="file"
                accept=".pem,.crt,.cer,.der"
              />
              <FieldDescription>
                Use the system trust store or supply a private CA.
              </FieldDescription>
            </Field>
            {profile?.customCa && (
              <Label className="checkbox-field">
                <Checkbox name="resetCa" />
                Restore system trust
              </Label>
            )}
            <CredentialFields secure includePassword={false} />
          </CollapsibleContent>
        </Collapsible>
      )}
      {result && (
        <Alert variant="destructive">
          <AlertDescription>{result}</AlertDescription>
        </Alert>
      )}
      <div className="actions connection-form-actions">
        <Button type="submit" variant="outline" disabled={pending}>
          Save
        </Button>
        <Button
          type="submit"
          name="operation"
          value="save-connect"
          disabled={pending}
        >
          {pending
            ? "Working…"
            : savedTarget
              ? "Retry connection"
              : "Save & Connect"}
        </Button>
      </div>
    </form>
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
        return actionFailure("Couldn’t open workspace", error)
      }
    },
    ""
  )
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
        <form className="form-stack" action={change}>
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
          <Button type="submit" disabled={pending}>
            Create workspace
          </Button>
        </form>
      </GlassDialog>
      {error && <p role="status">{error}</p>}
    </div>
  )
}

function EditProfile({
  profile,
  workspaceId,
  disabled = false,
}: {
  profile: Profile
  workspaceId?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)

  return (
    <GlassDialog
      open={open}
      onOpenChange={setOpen}
      title="Edit profile"
      className="connection-dialog"
      description={profile.name}
      trigger={
        <Button
          variant="outline"
          size="icon-sm"
          disabled={disabled}
          aria-label={`Edit ${profile.name}`}
          title={disabled ? "Disconnect before editing" : "Edit profile"}
        >
          <Pencil aria-hidden="true" />
        </Button>
      }
    >
      <ProfileForm
        profile={profile}
        workspaceId={workspaceId}
        onSaved={() => setOpen(false)}
      />
    </GlassDialog>
  )
}

export function ProfileRowAction({
  profile,
  workspaceId,
}: {
  profile: Profile
  workspaceId: string
}) {
  const router = useRouter()
  const [error, disconnect, pending] = useActionState(async () => {
    try {
      await api(`/profiles/${profile.id}/connection`, { method: "DELETE" })
      actionSuccess("MQTT disconnected", profile.name)
      router.refresh()
      return ""
    } catch (error) {
      return actionFailure("Couldn’t disconnect MQTT", error)
    }
  }, "")
  const disconnected = profile.connection.state === "disconnected"
  return (
    <div>
      <div className="flex flex-wrap items-center justify-end gap-1">
        {disconnected ? (
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href={`/workbench/${profile.id}?open=1`} />}
          >
            Open
          </Button>
        ) : (
          <form action={disconnect}>
            <Button type="submit" variant="outline" disabled={pending}>
              {profile.connection.state === "connected"
                ? "Disconnect"
                : "Cancel connection"}
            </Button>
          </form>
        )}
        <EditProfile
          profile={profile}
          workspaceId={workspaceId}
          disabled={!disconnected}
        />
        <Button
          variant="outline"
          size="icon-sm"
          nativeButton={false}
          aria-label={`Connection settings for ${profile.name}`}
          title="Connection settings"
          render={<Link href={`/connections/${profile.id}`} />}
        >
          <Settings aria-hidden="true" />
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function ProfileConnection({
  profile,
  workspaceId,
}: {
  profile: Profile
  workspaceId?: string
}) {
  const router = useRouter()
  const connection = useProfileConnection(profile)
  const connected = connection.state === "connected"
  const waiting =
    connection.state === "connecting" || connection.state === "reconnecting"
  const [result, submit, pending] = useActionState(
    async (_: string, fields: FormData) => {
      const operation = fields.get("operation")
      try {
        const path = `/profiles/${profile.id}`
        if (operation === "duplicate") {
          const copy = await api<Profile>(path + "/duplicate", {
            method: "POST",
          })
          actionSuccess("Broker profile duplicated", copy.name)
          router.push(`/connections/${copy.id}`)
        } else if (operation === "archive") {
          await api(path, { method: "DELETE" })
          actionSuccess("Broker profile archived", profile.name)
          router.push("/connections")
        } else if (operation === "disconnect") {
          await api(path + "/connection", { method: "DELETE" })
          actionSuccess("MQTT disconnected", profile.name)
          router.push("/connections")
        } else {
          const credentials = await connectionCredentials(fields)
          await api(path + "/connect", {
            method: "POST",
            body: JSON.stringify({
              ...credentials,
              rememberPassword: Boolean(credentials.password),
            }),
          })
          actionSuccess("MQTT connected", profile.name)
          router.push(`/workbench/${profile.id}`)
        }
        router.refresh()
        return ""
      } catch (error) {
        router.refresh()
        return actionFailure(
          operation === "connect"
            ? "MQTT connection failed"
            : operation === "disconnect"
              ? "Couldn’t disconnect MQTT"
              : "Broker profile action failed",
          error
        )
      }
    },
    ""
  )
  return (
    <div className="form-stack">
      <div className="actions">
        <Status tone={connected ? "good" : "neutral"}>
          {connection.state}
        </Status>
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href={`/workbench/${profile.id}`} />}
        >
          Open workbench
        </Button>
      </div>
      <form className="form-stack" action={submit}>
        {!connected && !waiting && (
          <CredentialFields
            includePassword={Boolean(profile.username)}
            secure={brokerTransports[profile.transport].secure}
            hasSavedPassword={profile.hasSavedPassword}
            profile={profile}
          />
        )}
        <div className="actions">
          <Button
            type="submit"
            disabled={pending}
            name="operation"
            value={connected || waiting ? "disconnect" : "connect"}
          >
            {waiting
              ? "Cancel connection"
              : connected
                ? "Disconnect"
                : "Connect"}
          </Button>
        </div>
        {(!workspaceId || (!connected && !waiting)) && (
          <Collapsible className="connection-advanced">
            <CollapsibleTrigger
              render={<Button type="button" variant="ghost" size="sm" />}
            >
              Profile actions
              <ChevronDown data-icon="inline-end" />
            </CollapsibleTrigger>
            <CollapsibleContent className="connection-options">
              <div className="actions">
                {!workspaceId && (
                  <Button
                    type="submit"
                    name="operation"
                    value="duplicate"
                    variant="outline"
                    disabled={pending}
                  >
                    Duplicate profile
                  </Button>
                )}
                {!connected && !waiting && (
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={pending}
                    name="operation"
                    value="archive"
                  >
                    Archive profile
                  </Button>
                )}
              </div>
            </CollapsibleContent>
          </Collapsible>
        )}
        {result && <p role="status">{result}</p>}
      </form>
      {!connected && !waiting && (
        <EditProfile profile={profile} workspaceId={workspaceId} />
      )}
    </div>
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
        router.push(`/connections/${saved.id}`)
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
        <Button type="submit" disabled={pending}>
          Import and save
        </Button>
        {status && <p role="status">{status}</p>}
      </form>
    </GlassDialog>
  )
}
