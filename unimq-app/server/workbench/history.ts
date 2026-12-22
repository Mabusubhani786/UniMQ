import { RE2 } from "re2-wasm"
import { extractJson } from "./json-view.ts"
import { randomUUID } from "node:crypto"
import { sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/better-sqlite3"
import type { z } from "zod"
import {
  ApiError,
  matchesFilter,
  mqtt5Properties,
  payloadLimit,
  type historyQuery,
} from "./input.ts"
import { getProfile, withDatabase, type Sqlite } from "./profiles.ts"

type HistoryQuery = z.infer<typeof historyQuery>

function evict(sqlite: Sqlite, condition: ReturnType<typeof sql>) {
  const rows = drizzle(sqlite).all<{ seq: number }>(sql`
    DELETE FROM ordinary_history WHERE observation_seq IN (
      SELECT observation_seq FROM ordinary_history WHERE ${condition}
    ) RETURNING observation_seq AS seq`)
  const reclaim =
    sqlite.prepare(`DELETE FROM message_observations WHERE observation_seq=?
    AND NOT EXISTS (SELECT 1 FROM message_pins WHERE observation_seq=message_observations.observation_seq)
`)
  for (const { seq } of rows) reclaim.run(seq)
  return rows.length
}

function makeRoom(
  sqlite: Sqlite,
  condition: ReturnType<typeof sql>,
  count: number,
  bytes: number,
  incoming: number
) {
  const overflow = drizzle(sqlite).get<{
    cutoff: number
  }>(sql`SELECT max(observation_seq) AS cutoff FROM (
    SELECT observation_seq, row_number() OVER (ORDER BY observation_seq DESC) AS recent,
      sum(payload_bytes) OVER (ORDER BY observation_seq DESC) AS total
    FROM ordinary_history WHERE ${condition}
  ) WHERE recent >= ${count} OR total > ${bytes - incoming}`)
  if (overflow?.cutoff != null)
    evict(sqlite, sql`${condition} AND observation_seq <= ${overflow.cutoff}`)
}

export function recordMessage(
  scope: { profileId: string; generationId: string; sessionId: string },
  packet: {
    topic: string
    payload: Buffer
    qos: 0 | 1 | 2
    retain: boolean
    dup?: boolean
    operationId?: string
    properties?: z.infer<typeof mqtt5Properties>
  }
) {
  if (packet.payload.length > payloadLimit)
    throw new ApiError(413, "Message payload exceeds the capture budget")
  withDatabase((sqlite) =>
    sqlite
      .transaction(() => {
        const { profileId, generationId, sessionId } = scope
        const time = Date.now()
        const local = drizzle(sqlite).get<{
          storage_mode: string
          max_count: number
          max_bytes: number
          topic_count: number
          topic_bytes: number
          max_age_ms: number | null
        }>(sql`
      SELECT p.storage_mode,p.max_count,p.max_bytes,p.max_age_ms,coalesce(t.max_count,p.per_topic_max_count) AS topic_count,
      coalesce(t.max_bytes,p.per_topic_max_bytes) AS topic_bytes
      FROM history_profile_policy p LEFT JOIN history_topic_policy t ON p.profile_id=t.profile_id AND t.topic=${packet.topic}
      WHERE p.profile_id=${profileId}`)
        const global = sqlite
          .prepare(
            "SELECT ordinary_max_count,ordinary_max_bytes,max_age_ms FROM history_global_policy WHERE singleton=1"
          )
          .get() as {
          ordinary_max_count: number
          ordinary_max_bytes: number
          max_age_ms: number | null
        }
        const levels = packet.topic.split("/")
        if (levels.length <= 64) {
          let parent: string | null = null
          for (let index = 0; index < levels.length; index++) {
            const path = levels.slice(0, index + 1).join("/")
            const concrete = Number(index === levels.length - 1)
            sqlite
              .prepare(
                `INSERT INTO topic_nodes VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(profile_id,topic_path) DO UPDATE SET
          concrete_observed=max(topic_nodes.concrete_observed,excluded.concrete_observed),
          observed_count=topic_nodes.observed_count+excluded.observed_count,
          last_seen_at_ms=coalesce(excluded.last_seen_at_ms,topic_nodes.last_seen_at_ms)`
              )
              .run(
                profileId,
                path,
                parent,
                concrete,
                concrete,
                concrete ? time : null
              )
            parent = path
          }
        }
        const size = packet.payload.length
        if (
          !local ||
          local.storage_mode !== "persistent" ||
          Math.min(
            local.max_count,
            local.topic_count,
            global.ordinary_max_count
          ) < 1 ||
          size >
            Math.min(
              local.max_bytes,
              local.topic_bytes,
              global.ordinary_max_bytes
            )
        )
          return

        const scopeSql = sql`profile_id=${profileId}`
        if (global.max_age_ms !== null)
          evict(
            sqlite,
            sql`observation_seq IN (
      SELECT observation_seq FROM message_observations WHERE observed_at_ms < ${time - global.max_age_ms})`
          )
        if (local.max_age_ms !== null)
          evict(
            sqlite,
            sql`${scopeSql} AND observation_seq IN (
      SELECT observation_seq FROM message_observations WHERE profile_id=${profileId} AND observed_at_ms < ${time - local.max_age_ms})`
          )
        const topicSql = sql`${scopeSql} AND topic=${packet.topic}`
        const capacities = [
          [
            topicSql,
            local.topic_count,
            local.topic_bytes,
            sqlite
              .prepare(
                "SELECT item_count AS n,item_bytes AS bytes FROM history_topic_usage WHERE profile_id=? AND topic=?"
              )
              .get(profileId, packet.topic),
          ],
          [
            scopeSql,
            local.max_count,
            local.max_bytes,
            sqlite
              .prepare(
                "SELECT ordinary_count AS n,ordinary_bytes AS bytes FROM history_profile_usage WHERE profile_id=?"
              )
              .get(profileId),
          ],
          [
            sql`1=1`,
            global.ordinary_max_count,
            global.ordinary_max_bytes,
            sqlite
              .prepare(
                "SELECT ordinary_count AS n,ordinary_bytes AS bytes FROM history_global_usage"
              )
              .get(),
          ],
        ] as const
        for (const [condition, count, bytes, usage] of capacities) {
          const { n, bytes: current } = (usage as
            { n: number; bytes: number } | undefined) ?? { n: 0, bytes: 0 }
          if (n >= count || current + size > bytes)
            makeRoom(sqlite, condition, count, bytes, size)
        }
        const record = sqlite
          .prepare(
            `INSERT INTO message_observations
      (message_id,profile_id,generation_id,session_id,topic,payload,observed_at_ms,direction,qos,retain,dup,publish_operation_id,protocol_properties_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            randomUUID(),
            profileId,
            generationId,
            sessionId,
            packet.topic,
            packet.payload,
            time,
            packet.operationId ? "outbound" : "inbound",
            packet.qos,
            Number(packet.retain),
            packet.dup === undefined ? null : Number(packet.dup),
            packet.operationId ?? null,
            JSON.stringify(
              mqtt5Properties.safeParse(packet.properties ?? {}).data ?? {}
            )
          )
        sqlite
          .prepare("INSERT INTO ordinary_history VALUES (?, ?, ?, ?)")
          .run(record.lastInsertRowid, profileId, packet.topic, size)
      })
      .immediate()
  )
}

interface MessageRow {
  id: string
  sequence: number
  topic: string
  observedAt: number
  direction: "inbound" | "outbound"
  qos: 0 | 1 | 2
  retained: number
  bytes: number
  pinned: number
}
const retainedScope = sql`(h.observation_seq IS NOT NULL OR p.observation_seq IS NOT NULL)`
const source = sql`FROM message_observations m LEFT JOIN ordinary_history h USING(observation_seq)
 LEFT JOIN message_pins p USING(observation_seq)`
const fields = sql`m.message_id AS id,m.observation_seq AS sequence,m.topic,m.observed_at_ms AS observedAt,
 m.direction,m.qos,m.retain AS retained,m.payload_bytes AS bytes,(p.observation_seq IS NOT NULL) AS pinned`

// Numeric literals compare by their original spelling so large integers cannot round into a match.
function scalarLiteral(source: string) {
  let value: unknown
  try {
    value = JSON.parse(source)
  } catch {
    throw new ApiError(400, "Expected a JSON scalar literal")
  }
  if (value === null || typeof value === "boolean" || typeof value === "string")
    return JSON.stringify(value)
  if (typeof value === "number") return source.trim()
  throw new ApiError(400, "Expected a JSON scalar literal")
}

export function history(
  profileId: string,
  query: HistoryQuery,
  after?: number
) {
  return withDatabase((sqlite) => {
    getProfile(sqlite, profileId)
    sqlite.function(
      "unimq_matches",
      { deterministic: true, directOnly: true },
      (topicName: string, filter: string) =>
        Number(matchesFilter(topicName, filter))
    )
    const conditions = [sql`m.profile_id=${profileId}`, retainedScope]
    if (query.before) conditions.push(sql`m.observation_seq < ${query.before}`)
    if (after !== undefined) conditions.push(sql`m.observation_seq > ${after}`)
    if (query.qos !== undefined)
      conditions.push(sql`m.qos = ${Number(query.qos)}`)
    if (query.from !== undefined)
      conditions.push(sql`m.observed_at_ms >= ${query.from}`)
    if (query.to !== undefined)
      conditions.push(sql`m.observed_at_ms <= ${query.to}`)
    if (query.direction) conditions.push(sql`m.direction = ${query.direction}`)
    if (query.pinned === "true")
      conditions.push(sql`p.observation_seq IS NOT NULL`)
    if (query.topic)
      conditions.push(sql`unimq_matches(m.topic, ${query.topic})=1`)
    if (query.text)
      conditions.push(sql`(instr(lower(m.topic),lower(${query.text})) > 0 OR
      instr(lower(CAST(substr(m.payload,1,65536) AS TEXT)),lower(${query.text})) > 0)`)
    if (
      query.regex ||
      query.jsonPointer !== undefined ||
      query.jsonLiteral !== undefined
    ) {
      let expected: string | undefined
      const pointer = query.jsonPointer
      if (pointer !== undefined || query.jsonLiteral !== undefined) {
        if (
          pointer === undefined ||
          query.jsonLiteral === undefined ||
          (pointer && (!pointer.startsWith("/") || /~(?![01])/.test(pointer)))
        ) {
          throw new ApiError(
            400,
            "Provide a valid JSON Pointer and a JSON scalar literal"
          )
        }
        expected = scalarLiteral(query.jsonLiteral)
      }
      let regex: RE2 | undefined
      if (query.regex) {
        try {
          regex = new RE2(query.regex, "u")
        } catch {
          throw new ApiError(400, "Invalid RE2 regular expression")
        }
      }
      const scanLimit = 256
      const candidates = drizzle(sqlite).all<
        MessageRow & { json: Buffer | null }
      >(sql`
        SELECT ${fields},CASE WHEN m.payload_bytes<=16384 THEN m.payload END AS json ${source}
        WHERE ${sql.join(conditions, sql` AND `)} ORDER BY m.observation_seq DESC LIMIT ${scanLimit + 1}`)
      const records: MessageRow[] = []
      const decoder = new TextDecoder("utf-8", { fatal: true })
      for (const { json, ...row } of candidates.slice(0, scanLimit)) {
        if (!json) continue
        try {
          const text = decoder.decode(json)
          if (regex && !regex.test(text)) continue
          if (
            pointer !== undefined &&
            scalarLiteral(extractJson(text, pointer)) !== expected
          )
            continue
          records.push(row)
        } catch {
          /* Non-UTF-8, incompatible, or ambiguous payloads do not match. */
        }
        if (records.length > query.limit) {
          const page = records.slice(0, query.limit)
          return { records: page, nextBefore: page.at(-1)?.sequence ?? null }
        }
      }
      return {
        records,
        nextBefore:
          candidates.length > scanLimit
            ? (candidates[scanLimit - 1]?.sequence ?? null)
            : null,
      }
    }
    const records = drizzle(sqlite)
      .all<MessageRow>(sql`SELECT ${fields} ${source}
      WHERE ${sql.join(conditions, sql` AND `)} ORDER BY m.observation_seq ${after === undefined ? sql`DESC` : sql`ASC`} LIMIT ${query.limit + 1}`)
    const rows = records.slice(0, query.limit)
    return {
      records: rows,
      nextBefore:
        records.length > query.limit ? (rows.at(-1)?.sequence ?? null) : null,
    }
  }, true)
}

export function message(profileId: string, messageId: string) {
  return withDatabase((sqlite) => {
    const row = drizzle(sqlite).get<
      MessageRow & { payload: Buffer; propertiesJson: string }
    >(sql`SELECT ${fields},m.payload,m.protocol_properties_json AS propertiesJson ${source}
      WHERE m.profile_id=${profileId} AND m.message_id=${messageId} AND ${retainedScope}`)
    if (!row) throw new ApiError(404, "Retained message not found")
    const { propertiesJson, ...record } = row
    return {
      ...record,
      properties: mqtt5Properties.parse(JSON.parse(propertiesJson)),
    }
  }, true)
}

export function pin(profileId: string, messageId: string, pinned: boolean) {
  const row = message(profileId, messageId)
  withDatabase((sqlite) => {
    if (pinned)
      sqlite
        .prepare(
          `INSERT INTO message_pins SELECT observation_seq,profile_id,payload_bytes,?
      FROM message_observations WHERE profile_id=? AND message_id=?
      AND NOT EXISTS (SELECT 1 FROM message_pins WHERE observation_seq=?)`
        )
        .run(Date.now(), profileId, messageId, row.sequence)
    else
      sqlite
        .prepare(
          "DELETE FROM message_pins WHERE profile_id=? AND observation_seq=?"
        )
        .run(profileId, row.sequence)
  })
}

export function topics(
  profileId: string,
  parent: string | null,
  after: string | undefined
) {
  return withDatabase((sqlite) => {
    getProfile(sqlite, profileId)
    const rows = drizzle(sqlite).all<{
      path: string
      concrete: number
      count: number
      lastSeen: number | null
    }>(sql`
      SELECT topic_path AS path,concrete_observed AS concrete,observed_count AS count,
        last_seen_at_ms AS lastSeen FROM topic_nodes
      WHERE profile_id=${profileId} AND parent_path IS ${parent}
      ${after === undefined ? sql`` : sql`AND topic_path > ${after}`} ORDER BY topic_path LIMIT 101`)
    return {
      records: rows.slice(0, 100),
      nextAfter: rows.length > 100 ? (rows[99]?.path ?? null) : null,
    }
  }, true)
}

export function topicActivity(profileId: string, path: string) {
  const width = 5 * 60 * 1000
  const now = Date.now()
  const start = Math.floor(now / width) * width - 11 * width
  return withDatabase((sqlite) => {
    getProfile(sqlite, profileId)
    const rows = sqlite
      .prepare(
        `SELECT CAST((observed_at_ms - ?) / ? AS INTEGER) AS slot, count(*) AS count
       FROM message_observations WHERE profile_id=? AND topic=?
        AND observed_at_ms BETWEEN ? AND ? GROUP BY slot`
      )
      .all(start, width, profileId, path, start, now) as {
      slot: number
      count: number
    }[]
    const counts = new Map(rows.map((row) => [row.slot, row.count]))
    return {
      width,
      buckets: Array.from({ length: 12 }, (_, slot) => ({
        start: start + slot * width,
        count: counts.get(slot) ?? 0,
      })),
    }
  }, true)
}

export function topicPins(profileId: string) {
  return withDatabase((sqlite) => {
    getProfile(sqlite, profileId)
    return sqlite
      .prepare(
        "SELECT topic_path AS topic,kind FROM topic_pins WHERE profile_id=? ORDER BY topic_path,kind LIMIT 200"
      )
      .all(profileId)
  }, true)
}

export function setTopicPin(
  profileId: string,
  topic: string,
  kind: "pin" | "favorite",
  enabled: boolean
) {
  withDatabase((sqlite) => {
    getProfile(sqlite, profileId)
    if (enabled) {
      if (
        !sqlite
          .prepare(
            "SELECT 1 FROM topic_nodes WHERE profile_id=? AND topic_path=? AND concrete_observed=1"
          )
          .get(profileId, topic)
      ) {
        throw new ApiError(404, "Observed topic not found")
      }
      if (
        !sqlite
          .prepare(
            "SELECT 1 FROM topic_pins WHERE profile_id=? AND topic_path=? AND kind=?"
          )
          .get(profileId, topic, kind)
      ) {
        sqlite
          .prepare("INSERT INTO topic_pins VALUES (?,?,?,?)")
          .run(profileId, topic, kind, Date.now())
      }
    } else
      sqlite
        .prepare(
          "DELETE FROM topic_pins WHERE profile_id=? AND topic_path=? AND kind=?"
        )
        .run(profileId, topic, kind)
  })
}

export function topicBranch(
  profileId: string,
  topic: string,
  includePayloads = false
) {
  return withDatabase((sqlite) => {
    getProfile(sqlite, profileId)
    const rows = sqlite
      .prepare(
        `SELECT topic_path AS topic,observed_count AS observedCount,last_seen_at_ms AS lastSeen
      FROM topic_nodes WHERE profile_id=? AND concrete_observed=1
      AND (topic_path=? OR substr(topic_path,1,length(?)+1)=?||'/') ORDER BY topic_path LIMIT 501`
      )
      .all(profileId, topic, topic, topic) as {
      topic: string
      observedCount: number
      lastSeen: number
    }[]
    if (rows.length > 500)
      throw new ApiError(413, "Narrow the branch before copying")
    if (!includePayloads) return rows
    const latest =
      sqlite.prepare(`SELECT m.message_id AS id,m.observed_at_ms AS observedAt,m.payload_bytes AS bytes,
      CASE WHEN m.payload_bytes<=16384 THEN m.payload END AS payload
      FROM message_observations m WHERE m.profile_id=? AND m.topic=? AND
      (EXISTS(SELECT 1 FROM ordinary_history h WHERE h.observation_seq=m.observation_seq)
       OR EXISTS(SELECT 1 FROM message_pins p WHERE p.observation_seq=m.observation_seq))
      ORDER BY m.observation_seq DESC LIMIT 1`)
    let bytes = 0
    return rows.map((row) => {
      const item = latest.get(profileId, row.topic) as
        | {
            id: string
            observedAt: number
            bytes: number
            payload: Buffer | null
          }
        | undefined
      if (!item) return { ...row, latest: null }
      const { payload, ...metadata } = item
      const include = payload !== null && bytes + payload.length <= 1024 * 1024
      if (include) bytes += payload.length
      return {
        ...row,
        latest: {
          ...metadata,
          encoding: "base64",
          data: include ? payload.toString("base64") : null,
          omitted: !include,
        },
      }
    })
  }, true)
}

export function clearHistory(profileId: string, topic?: string) {
  return withDatabase((sqlite) =>
    sqlite
      .transaction(() => {
        getProfile(sqlite, profileId)
        return evict(
          sqlite,
          topic === undefined
            ? sql`profile_id=${profileId}`
            : sql`profile_id=${profileId} AND topic=${topic}`
        )
      })
      .immediate()
  )
}

export function inspectPayload(payload: Buffer) {
  let text: string | null = null
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      payload
    )
  } catch {}
  // Keep parsed and display forms bounded. The Base64 representation preserves all bytes.
  let json: string | undefined
  let format = text === null ? "binary" : "text"
  if (text !== null && payload.length <= 65536) {
    // Validate the JSON grammar without reserializing numbers or duplicate keys.
    try {
      JSON.parse(text)
      format = "json"
      json = text
    } catch {}
  }
  return {
    format,
    text: payload.length <= 65536 ? text : null,
    json,
    base64: payload.toString("base64"),
    hex: payload.length <= 65536 ? payload.toString("hex") : null,
  }
}
