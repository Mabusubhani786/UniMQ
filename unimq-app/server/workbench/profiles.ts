import { createHash, randomUUID, X509Certificate } from "node:crypto"
import { drizzle } from "drizzle-orm/better-sqlite3"
import { sql } from "drizzle-orm"
import { z } from "zod"
import { databasePath, openDatabase, readSchemaVersion } from "../database.ts"
import { ApiError, profile } from "./input.ts"

type ProfileInput = z.infer<typeof profile>
export type Sqlite = ReturnType<typeof openDatabase>

export function withDatabase<T>(
  run: (sqlite: Sqlite) => T,
  readonly = false
): T {
  let sqlite: Sqlite
  try {
    sqlite = openDatabase(databasePath(), readonly)
  } catch {
    throw new ApiError(
      503,
      "Initialize the UniMQ database before using the workbench"
    )
  }
  try {
    try {
      readSchemaVersion(sqlite)
    } catch {
      throw new ApiError(503, "The UniMQ database schema is unavailable")
    }
    return run(sqlite)
  } finally {
    sqlite.close()
  }
}

interface ProfileRow {
  id: string
  name: string
  revision: number
  lifecycle: "active" | "archived"
  host: string
  port: number
  transport: ProfileInput["transport"]
  protocol: ProfileInput["protocol"]
  websocketPath: string | null
  clientId: string
  username: string | null
  trustSetId: string | null
  passwordSecretId: string | null
  clientIdentityId: string | null
  websocketSecretId: string | null
  reconnectEnabled: number
  cleanStart: number
  sessionExpiry: number | null
}

export function isWorkspaceProfile(sqlite: Sqlite, profileId: string) {
  return Boolean(
    sqlite
      .prepare("SELECT 1 FROM workspace_profiles WHERE profile_id=? LIMIT 1")
      .get(profileId)
  )
}
const selection = sql`SELECT p.profile_id AS id, p.display_name AS name, p.current_revision AS revision,
 p.lifecycle, r.host, r.port, r.transport, r.mqtt_version AS protocol, r.websocket_path AS websocketPath,
 r.client_id AS clientId, r.username, r.trust_set_id AS trustSetId, r.password_secret_id AS passwordSecretId,
 r.client_identity_id AS clientIdentityId, r.websocket_secret_id AS websocketSecretId,r.reconnect_enabled AS reconnectEnabled,r.clean_start AS cleanStart,r.session_expiry_s AS sessionExpiry
 FROM broker_profiles p JOIN profile_revisions r ON p.profile_id=r.profile_id AND p.current_revision=r.revision`

export function getProfile(sqlite: Sqlite, profileId: string) {
  const row = drizzle(sqlite).get<ProfileRow>(
    sql`${selection} WHERE p.profile_id=${profileId} AND p.lifecycle='active'`
  )
  if (!row) throw new ApiError(404, "Broker profile not found")
  return row
}

export function publicProfile({
  id,
  name,
  revision,
  host,
  port,
  transport,
  protocol,
  websocketPath,
  clientId,
  username,
  trustSetId,
  reconnectEnabled,
  cleanStart,
}: ProfileRow) {
  return {
    id,
    name,
    revision,
    host,
    port,
    transport,
    protocol,
    websocketPath,
    clientId,
    username,
    customCa: Boolean(trustSetId),
    reconnect: Boolean(reconnectEnabled),
    persistentSession: !cleanStart,
  }
}

export function listProfiles() {
  return withDatabase(
    (sqlite) =>
      drizzle(sqlite)
        .all<ProfileRow>(
          sql`${selection}
    WHERE p.lifecycle='active' ORDER BY p.display_name, p.profile_id LIMIT 200`
        )
        .map(publicProfile),
    true
  )
}

function importTrustSet(
  sqlite: Sqlite,
  profileId: string,
  bundle: string | Buffer,
  time: number
) {
  const pattern =
    /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g
  const blocks = typeof bundle === "string" ? bundle.match(pattern) : [bundle]
  if (
    !blocks ||
    blocks.length > 16 ||
    (typeof bundle === "string" && bundle.replaceAll(pattern, "").trim())
  ) {
    throw new ApiError(
      400,
      "Expected one DER CA certificate or a PEM bundle with 1–16 CA certificates"
    )
  }
  const trustSet = randomUUID()
  sqlite
    .prepare("INSERT INTO ca_trust_sets VALUES (?, ?, ?)")
    .run(profileId, trustSet, time)
  for (const block of blocks) {
    let cert: X509Certificate
    try {
      cert = new X509Certificate(block)
    } catch {
      throw new ApiError(400, "Invalid CA certificate")
    }
    if (Buffer.isBuffer(block) && !block.equals(cert.raw)) {
      throw new ApiError(
        400,
        "DER input must contain exactly one CA certificate"
      )
    }
    if (
      !cert.ca ||
      Date.parse(cert.validFrom) > time ||
      Date.parse(cert.validTo) <= time
    ) {
      throw new ApiError(400, "CA certificate must currently be valid")
    }
    const digest = createHash("sha256").update(cert.raw).digest()
    sqlite
      .prepare(
        `INSERT INTO ca_certificates
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(profile_id, sha256) DO NOTHING`
      )
      .run(
        profileId,
        randomUUID(),
        cert.raw,
        digest,
        cert.subject,
        cert.issuer,
        Date.parse(cert.validFrom),
        Date.parse(cert.validTo),
        time
      )
    sqlite
      .prepare(
        `INSERT OR IGNORE INTO ca_trust_members
      SELECT profile_id, ?, ca_id FROM ca_certificates WHERE profile_id=? AND sha256=?`
      )
      .run(trustSet, profileId, digest)
  }
  return trustSet
}

export function saveProfile(
  input: ProfileInput,
  edit?: { id: string; revision: number },
  workspaceId?: string
) {
  return withDatabase((sqlite) =>
    sqlite
      .transaction(() => {
        const profileId = edit?.id ?? randomUUID()
        const previous = edit && getProfile(sqlite, profileId)
        if (previous && previous.revision !== edit?.revision)
          throw new ApiError(
            409,
            "Broker profile changed. Reload before saving."
          )
        if (
          previous?.passwordSecretId ||
          previous?.clientIdentityId ||
          previous?.websocketSecretId
        ) {
          throw new ApiError(
            409,
            "This profile uses a credential store unavailable to this runtime"
          )
        }
        if (
          sqlite
            .prepare(
              "SELECT 1 FROM connection_generations WHERE profile_id=? AND ended_at_ms IS NULL"
            )
            .get(profileId)
        ) {
          throw new ApiError(
            409,
            "Disconnect the broker before editing its profile"
          )
        }
        const time = Date.now()
        const revision = (previous?.revision ?? 0) + 1
        if (!previous)
          sqlite
            .prepare(
              "INSERT INTO broker_profiles VALUES (?, ?, 1, 'active', ?, ?)"
            )
            .run(profileId, input.name, time, time)
        const isSecure = input.transport === "tls" || input.transport === "wss"
        const isWebsocket =
          input.transport === "ws" || input.transport === "wss"
        if (input.caBundle !== undefined && input.caDer !== undefined)
          throw new ApiError(
            400,
            "Specify CA certificates as either PEM or DER"
          )
        const ca = input.caDer
          ? Buffer.from(input.caDer, "base64")
          : input.caBundle
        if (!isSecure && ca)
          throw new ApiError(400, "Custom CA trust requires TLS or WSS")
        const trustSet = isSecure
          ? ca
            ? importTrustSet(sqlite, profileId, ca, time)
            : ca === ""
              ? null
              : (previous?.trustSetId ?? null)
          : null
        const persistent = input.persistentSession ?? previous?.cleanStart === 0
        sqlite
          .prepare(
            `INSERT INTO profile_revisions
      (profile_id,revision,host,port,transport,mqtt_version,websocket_path,client_id,username,
       trust_mode,trust_set_id,min_tls,clean_start,session_expiry_s,keepalive_s,connect_timeout_ms,
       reconnect_enabled,reconnect_base_ms,reconnect_max_ms,created_at_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 30, 8000, ?, 1000, 30000, ?)`
          )
          .run(
            profileId,
            revision,
            input.host,
            input.port,
            input.transport,
            input.protocol,
            isWebsocket ? (input.websocketPath ?? "/mqtt") : null,
            input.clientId ??
              previous?.clientId ??
              `unimq-${profileId.slice(0, 16)}`,
            input.username ?? null,
            isSecure ? (trustSet ? "custom" : "system") : "none",
            trustSet,
            isSecure ? "1.2" : null,
            Number(!persistent),
            input.protocol === "5.0" ? (persistent ? 3600 : 0) : null,
            Number(input.reconnect ?? Boolean(previous?.reconnectEnabled)),
            time
          )
        if (previous)
          sqlite
            .prepare(
              "UPDATE broker_profiles SET display_name=?, current_revision=?, updated_at_ms=? WHERE profile_id=?"
            )
            .run(input.name, revision, time, profileId)
        if (workspaceId) {
          if (
            !sqlite
              .prepare("SELECT 1 FROM workspaces WHERE workspace_id=?")
              .get(workspaceId)
          )
            throw new ApiError(404, "Workspace not found")
          if (
            !sqlite
              .prepare(
                "SELECT 1 FROM workspace_profiles WHERE workspace_id=? AND profile_id=?"
              )
              .get(workspaceId, profileId)
          ) {
            if (edit)
              throw new ApiError(
                404,
                "Broker profile is outside this workspace"
              )
            const order = sqlite
              .prepare(
                "SELECT COALESCE(MAX(sort_order), -1) + 1 AS next, count(*) AS total FROM workspace_profiles WHERE workspace_id=?"
              )
              .get(workspaceId) as { next: number; total: number }
            if (order.total >= 100)
              throw new ApiError(
                409,
                "This workspace already has 100 connections"
              )
            sqlite
              .prepare("INSERT INTO workspace_profiles VALUES (?, ?, ?)")
              .run(workspaceId, profileId, order.next)
            sqlite
              .prepare(
                `UPDATE workspaces SET revision=revision+1,
               view_state_json=CASE WHEN json_extract(view_state_json, '$.activeProfile') IS NULL
                 THEN json_set(view_state_json, '$.activeProfile', ?) ELSE view_state_json END WHERE workspace_id=?`
              )
              .run(profileId, workspaceId)
          }
        }
        return publicProfile(getProfile(sqlite, profileId))
      })
      .immediate()
  )
}

export function archiveProfile(profileId: string) {
  withDatabase((sqlite) =>
    sqlite
      .transaction(() => {
        getProfile(sqlite, profileId)
        if (
          sqlite
            .prepare(
              "SELECT 1 FROM connection_generations WHERE profile_id=? AND ended_at_ms IS NULL"
            )
            .get(profileId)
        ) {
          throw new ApiError(
            409,
            "Disconnect the broker before archiving its profile"
          )
        }
        sqlite
          .prepare(
            "UPDATE broker_profiles SET lifecycle='archived', updated_at_ms=? WHERE profile_id=?"
          )
          .run(Date.now(), profileId)
      })
      .immediate()
  )
}

export const profileBackup = z.strictObject({
  version: z.literal(1),
  profile: profile.omit({ caDer: true }),
})

function profileConfiguration(
  profileId: string
): z.infer<typeof profileBackup> {
  return withDatabase((sqlite) => {
    const p = getProfile(sqlite, profileId)
    const trust = p.trustSetId
      ? (sqlite
          .prepare(
            `SELECT c.der_bytes AS der FROM ca_trust_members m
      JOIN ca_certificates c USING(profile_id,ca_id) WHERE m.profile_id=? AND m.trust_set_id=? ORDER BY c.ca_id`
          )
          .all(profileId, p.trustSetId) as { der: Buffer }[])
      : []
    return {
      version: 1,
      profile: {
        name: p.name,
        host: p.host,
        port: p.port,
        protocol: p.protocol,
        transport: p.transport,
        clientId: p.clientId,
        username: p.username ?? undefined,
        websocketPath: p.websocketPath ?? undefined,
        reconnect: Boolean(p.reconnectEnabled),
        persistentSession: !p.cleanStart,
        caBundle: trust.length
          ? trust
              .map(({ der }) => new X509Certificate(der).toString())
              .join("\n")
          : undefined,
      },
    }
  }, true)
}

export function duplicateProfile(profileId: string) {
  const { profile } = profileConfiguration(profileId)
  return saveProfile({
    ...profile,
    name: `${profile.name.slice(0, 249)} (copy)`,
    clientId: undefined,
  })
}
