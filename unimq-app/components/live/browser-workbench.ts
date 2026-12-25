import type { Database, SqlValue } from "sql.js"
import type { Profile } from "@/components/live/types"
import { defaultTopicPreferences } from "@/lib/topic-preferences"
import { defaultShortcuts } from "@/lib/shortcuts"
import { browserDatabase } from "./browser-database"

type Workspace = {
  id: string
  name: string
  activeProfile: null
  profileCount: number
}

const workspaceSelection = `
  SELECT w.id, w.name, NULL AS activeProfile, COUNT(p.profile_id) AS profileCount
    FROM workspace w LEFT JOIN workspace_profile p ON p.workspace_id=w.id
    GROUP BY w.id ORDER BY w.opened_at DESC, w.id
`

function rows<T>(db: Database, sql: string, params: SqlValue[] = []): T[] {
  const statement = db.prepare(sql, params)
  try {
    const result: T[] = []
    while (statement.step()) result.push(statement.getAsObject() as T)
    return result
  } finally {
    statement.free()
  }
}

function setting(db: Database, key: string) {
  return rows<{ value: string }>(db, "SELECT value FROM setting WHERE key=?", [key])[0]?.value
}

function setSetting(db: Database, key: string, value: string) {
  db.run("INSERT OR REPLACE INTO setting VALUES (?, ?)", [key, value])
}

function workspaces(db: Database) {
  const records = rows<Workspace>(db, workspaceSelection)
  const active = records.find(({ id }) => id === setting(db, "active_workspace"))
  return { records, active: active ?? null }
}

function profiles(db: Database, workspaceId?: string) {
  const records = workspaceId
    ? rows<{ config: string }>(db, `SELECT p.config FROM profile p
      JOIN workspace_profile w ON w.profile_id=p.id WHERE w.workspace_id=?
      ORDER BY p.name, p.id`, [workspaceId])
    : rows<{ config: string }>(db, "SELECT config FROM profile ORDER BY name, id")

  return records.map(({ config }) => JSON.parse(config) as Profile)
}

export function browserConnections() {
  return browserDatabase(false, (db) => {
    const { active, records } = workspaces(db)
    const assigned = new Set(rows<{ id: string }>(db,
      "SELECT DISTINCT profile_id AS id FROM workspace_profile").map(({ id }) => id))
    return {
      active, records, profiles: active ? profiles(db, active.id) : [],
      availableToAdd: profiles(db).filter(({ id }) => !assigned.has(id)),
    }
  })
}

function normalizeName(value: unknown) {
  const name = typeof value === "string" ? value.trim() : ""
  if (!name || name.length > 256) throw new Error("Enter a name of up to 256 characters.")
  return name
}

function saveProfile(db: Database, input: Record<string, unknown>, id?: string) {
  const current = id
    ? rows<{ config: string }>(db, "SELECT config FROM profile WHERE id=?", [id])[0]
    : undefined
  if (id && !current) throw new Error("Broker profile not found.")
  const previous = current ? JSON.parse(current.config) as Profile : undefined
  if (previous && input.revision !== previous.revision)
    throw new Error("The broker profile changed. Open it again before saving.")

  const name = normalizeName(input.name)
  const host = typeof input.host === "string" ? input.host.trim() : ""
  const port = Number(input.port)
  const transport = input.transport
  if (
    !host || host.length > 255 || !Number.isInteger(port) || port < 1 || port > 65535 ||
    (transport !== "tcp" && transport !== "tls" && transport !== "ws" && transport !== "wss")
  ) throw new Error("Enter a valid broker host, port and transport.")

  const saved: Profile = {
    id: id ?? crypto.randomUUID(),
    name,
    revision: (previous?.revision ?? 0) + 1,
    host,
    port,
    transport,
    protocol: input.protocol === "5.0" ? "5.0" : "3.1.1",
    websocketPath: typeof input.websocketPath === "string" ? input.websocketPath : null,
    clientId: previous?.clientId ?? `unimq-${crypto.randomUUID()}`,
    username: typeof input.username === "string" ? input.username : null,
    allowPlaintext: input.allowPlaintext === true,
    customCa: false,
    hasSavedPassword: false,
    reconnect: false,
    persistentSession: false,
    connection: { state: "disconnected", reconnectAttempt: 0, generationId: null },
  }
  db.run(`INSERT INTO profile VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, config=excluded.config`,
    [saved.id, saved.name, JSON.stringify(saved)])
  if (!id && typeof input.workspaceId === "string") {
    db.run("INSERT INTO workspace_profile VALUES (?, ?)", [input.workspaceId, saved.id])
  }
  return saved
}

export const browserDataChanged = "unimq-browser-data-changed"

export async function browserRequest(path: string, init?: RequestInit) {
  const method = init?.method ?? "GET"
  const write = method !== "GET"
  const [, resource, id, action] = path.split("/")
  const input: Record<string, unknown> = typeof init?.body === "string" ? JSON.parse(init.body) : {}
  const result = await browserDatabase(write, (db) => {
    if (resource === "workspaces") {
      if (!id && method === "GET") return workspaces(db)
      if (!id && method === "POST") {
        const newId = crypto.randomUUID()
        const name = normalizeName(input.name)
        db.run("INSERT INTO workspace (id, name) VALUES (?, ?)", [newId, name])
        for (const profileId of new Set(Array.isArray(input.profiles) ? input.profiles : [])) {
          db.run("INSERT INTO workspace_profile VALUES (?, ?)", [newId, String(profileId)])
        }
        return { id: newId, name }
      }
      if (id && action === "open" && method === "POST") {
        db.run("UPDATE workspace SET opened_at=? WHERE id=?", [Date.now(), id])
        if (!db.getRowsModified()) throw new Error("Workspace not found.")
        setSetting(db, "active_workspace", id)
        return workspaces(db).active
      }
      if (id && !action && method === "DELETE") {
        db.run("DELETE FROM workspace WHERE id=?", [id])
        db.run("DELETE FROM setting WHERE key='active_workspace' AND value=?", [id])
        return
      }
    }
    if (resource === "profiles" && !action) {
      if (!id && method === "GET") return { records: profiles(db) }
      if (!id && method === "POST") return saveProfile(db, input)
      if (id && method === "PUT") return saveProfile(db, input, id)
      if (id && method === "DELETE") {
        db.run("DELETE FROM profile WHERE id=?", [id])
        return
      }
    }
    if (resource === "settings" && !id) {
      const previous = { ...defaultTopicPreferences, theme: "system",
        ...JSON.parse(setting(db, "appearance") ?? "{}") }
      if (!write) return previous
      const next = { ...previous, ...input }
      setSetting(db, "appearance", JSON.stringify(next))
      return next
    }
    if (resource === "settings" && id === "shortcuts") {
      if (!write) return JSON.parse(setting(db, "shortcuts") ?? JSON.stringify(defaultShortcuts))
      setSetting(db, "shortcuts", JSON.stringify(input))
      return input
    }
    throw new Error("Live MQTT connections require the local UniMQ workbench.")
  })
  if (write) window.dispatchEvent(new Event(browserDataChanged))
  return result
}
