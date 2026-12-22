"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useActionState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { GlassDialog, Status } from "@/components/workbench/ui"
import { api, errorText } from "./api"
import type { Profile } from "./types"

async function fileText(value: FormDataEntryValue | null) {
  return value instanceof File && value.size > 0 ? value.text() : undefined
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

export function ProfileForm({ profile }: { profile?: Profile }) {
  const router = useRouter()
  const [result, submit, pending] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        const ca = fields.get("ca")
        const caText = await fileText(ca)
        const pem = caText?.trimStart().startsWith("-----BEGIN")
        const saved = await api<Profile>(
          profile ? `/profiles/${profile.id}` : "/profiles",
          {
            method: profile ? "PUT" : "POST",
            body: JSON.stringify({
              name: fields.get("name"),
              host: fields.get("host"),
              port: Number(fields.get("port")),
              transport: fields.get("transport"),
              protocol: fields.get("protocol"),
              revision: profile?.revision,
              clientId: fields.get("clientId") || undefined,
              username: fields.get("username") || undefined,
              websocketPath: fields.get("websocketPath") || undefined,
              reconnect: fields.has("reconnect"),
              persistentSession: fields.has("persistentSession"),
              caBundle: fields.has("resetCa") ? "" : pem ? caText : undefined,
              caDer:
                !fields.has("resetCa") && caText && !pem
                  ? await fileBase64(ca)
                  : undefined,
            }),
          }
        )
        router.push(`/connections/${saved.id}`)
        router.refresh()
        return "Profile saved"
      } catch (error) {
        return errorText(error)
      }
    },
    ""
  )
  return (
    <form className="form-stack" action={submit}>
      <label>
        Profile name
        <input
          name="name"
          required
          maxLength={256}
          defaultValue={profile?.name}
        />
      </label>
      <label>
        Host
        <input
          name="host"
          required
          maxLength={253}
          defaultValue={profile?.host ?? "127.0.0.1"}
          className="mono"
        />
      </label>
      <div className="field-grid">
        <label>
          Port
          <input
            name="port"
            type="number"
            min={1}
            max={65535}
            required
            defaultValue={profile?.port ?? 8883}
          />
        </label>
        <label>
          Protocol
          <select name="protocol" defaultValue={profile?.protocol ?? "5.0"}>
            <option>5.0</option>
            <option>3.1.1</option>
          </select>
        </label>
      </div>
      <label>
        Transport
        <select name="transport" defaultValue={profile?.transport ?? "tls"}>
          <option value="tls">TLS</option>
          <option value="wss">WSS</option>
          <option value="tcp">TCP</option>
          <option value="ws">WS</option>
        </select>
      </label>
      <label>
        WebSocket path
        <input
          name="websocketPath"
          defaultValue={profile?.websocketPath ?? ""}
          placeholder="/mqtt"
        />
      </label>
      <label>
        Client ID
        <input
          name="clientId"
          defaultValue={profile?.clientId}
          placeholder="Generated when empty"
        />
      </label>
      <label>
        Username
        <input
          name="username"
          autoComplete="off"
          defaultValue={profile?.username ?? ""}
        />
      </label>
      <label>
        CA certificate file (PEM or DER)
        <input name="ca" type="file" accept=".pem,.crt,.cer,.der" />
      </label>
      {profile?.customCa && (
        <label className="checkbox-field">
          <input name="resetCa" type="checkbox" /> Restore system trust
        </label>
      )}
      <label className="checkbox-field">
        <input
          name="reconnect"
          type="checkbox"
          defaultChecked={profile?.reconnect}
        />{" "}
        Reconnect automatically after transient failures
      </label>
      <label className="checkbox-field">
        <input
          name="persistentSession"
          type="checkbox"
          defaultChecked={profile?.persistentSession}
        />{" "}
        Resume broker sessions with this client ID
      </label>
      <div className="actions">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save profile"}
        </Button>
      </div>
      {result && <p role="status">{result}</p>}
    </form>
  )
}

export function ProfileConnection({ profile }: { profile: Profile }) {
  const router = useRouter()
  const connected = profile.connection.state === "connected"
  const waiting =
    profile.connection.state === "connecting" ||
    profile.connection.state === "reconnecting"
  useEffect(() => {
    if (!waiting && !connected) return
    const timer = setInterval(() => router.refresh(), 2000)
    return () => clearInterval(timer)
  }, [router, waiting, connected])
  const [result, submit, pending] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        const operation = fields.get("operation")
        const path = `/profiles/${profile.id}`
        if (operation === "duplicate") {
          const copy = await api<Profile>(path + "/duplicate", {
            method: "POST",
          })
          router.push(`/connections/${copy.id}`)
        } else if (operation === "archive") {
          await api(path, { method: "DELETE" })
          router.push("/connections")
        } else if (operation === "disconnect") {
          await api(path + "/connection", { method: "DELETE" })
        } else {
          const pfxBase64 = await fileBase64(fields.get("pfx"))
          await api(path + "/connect", {
            method: "POST",
            body: JSON.stringify({
              password: fields.get("password") || undefined,
              cert: await fileText(fields.get("cert")),
              key: await fileText(fields.get("key")),
              pfx: pfxBase64,
              passphrase: fields.get("passphrase") || undefined,
              allowPlaintext: fields.has("allowPlaintext"),
            }),
          })
        }
        router.refresh()
        return "Connection updated"
      } catch (error) {
        router.refresh()
        return errorText(error)
      }
    },
    ""
  )
  return (
    <div className="form-stack">
      <div className="actions">
        <Status tone={connected ? "good" : "neutral"}>
          {profile.connection.state}
        </Status>
        <Button render={<Link href={`/workbench/${profile.id}`} />}>
          Open workbench
        </Button>
        <a
          className="text-link"
          href={`/api/profiles/${profile.id}/backup`}
          download
        >
          Export profile
        </a>
      </div>
      <form className="form-stack" action={submit}>
        {!connected && !waiting && (
          <>
            {profile.username && (
              <label>
                Password for this session
                <input name="password" type="password" autoComplete="off" />
              </label>
            )}
            {["tcp", "ws"].includes(profile.transport) ? (
              <label className="checkbox-field">
                <input name="allowPlaintext" type="checkbox" /> Allow this
                unencrypted connection
              </label>
            ) : (
              <details className="form-details">
                <summary>Mutual TLS credentials for this session</summary>
                <div className="form-stack">
                  <label>
                    Client certificate
                    <input name="cert" type="file" accept=".pem,.crt" />
                  </label>
                  <label>
                    Private key
                    <input name="key" type="file" accept=".pem,.key" />
                  </label>
                  <label>
                    Or a PKCS#12 bundle
                    <input name="pfx" type="file" accept=".p12,.pfx" />
                  </label>
                  <label>
                    Passphrase
                    <input
                      name="passphrase"
                      type="password"
                      autoComplete="off"
                    />
                  </label>
                </div>
              </details>
            )}
          </>
        )}
        <div className="actions">
          <Button
            type="submit"
            name="operation"
            value="duplicate"
            variant="outline"
            disabled={pending}
          >
            Duplicate profile
          </Button>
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
        {result && <p role="status">{result}</p>}
      </form>
      {!connected && !waiting && (
        <GlassDialog
          title="Edit profile"
          description={profile.name}
          trigger={<Button variant="outline">Edit profile</Button>}
        >
          <ProfileForm profile={profile} />
        </GlassDialog>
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
        return "Profile imported"
      } catch (error) {
        return errorText(error)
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
        <label>
          Profile backup
          <input
            type="file"
            name="backup"
            accept=".json,application/json"
            required
          />
        </label>
        <Button type="submit" disabled={pending}>
          Import and save
        </Button>
        {status && <p role="status">{status}</p>}
      </form>
    </GlassDialog>
  )
}
