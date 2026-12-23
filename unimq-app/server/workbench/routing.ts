import { randomUUID } from "node:crypto"
import { z } from "zod"
import { ApiError, filter, id, matchesFilter } from "./input.ts"
import { extractJson, scalarLiteral } from "./json-view.ts"
import { getProfile, withDatabase, type Sqlite } from "./profiles.ts"

const name = z.string().trim().min(1).max(256)
const predicate = z.strictObject({
  pointer: z
    .string()
    .max(1024)
    .refine(
      (value) => (!value || value.startsWith("/")) && !/~(?![01])/.test(value)
    ),
  literal: z
    .string()
    .min(1)
    .max(256)
    .refine((value) => {
      try {
        scalarLiteral(value)
        return true
      } catch {
        return false
      }
    }, "Expected a JSON scalar literal"),
})
export const queueInput = z.strictObject({
  name,
  maxEntries: z.number().int().min(1).max(100000),
  maxBytes: z
    .number()
    .int()
    .min(1)
    .max(512 * 1024 * 1024),
})
export const ruleInput = z.strictObject({
  name,
  profileId: id,
  queueId: id,
  filter,
  predicate: predicate.optional(),
  enabled: z.boolean(),
})

export function setRoutingEnabled(enabled: boolean) {
  return withDatabase((db) => {
    db.prepare(
      `UPDATE feature_gates SET enabled=?,approval_ref=?,updated_at_ms=?
      WHERE feature_key IN ('queues','rules')`
    ).run(Number(enabled), enabled ? "Q14 local operator" : null, Date.now())
    return { enabled }
  })
}

export function routingState() {
  return withDatabase(
    (db) => ({
      enabled: Boolean(
        db
          .prepare(
            "SELECT 1 FROM feature_gates WHERE feature_key='rules' AND enabled=1"
          )
          .get()
      ),
      queues: db
        .prepare<
          [],
          {
            id: string
            name: string
            state: string
            maxEntries: number
            maxBytes: number
            entries: number
            bytes: number
          }
        >(
          `SELECT q.queue_id AS id,name,state,max_entries AS maxEntries,max_bytes AS maxBytes,
      entry_count AS entries,entry_bytes AS bytes FROM message_queues q JOIN queue_usage u USING(queue_id)
      ORDER BY name, id LIMIT 100`
        )
        .all(),
      rules: db
        .prepare<
          [],
          {
            id: string
            name: string
            state: string
            revision: number
            profileId: string
            queueId: string
            filter: string
            predicate: string
          }
        >(
          `SELECT r.rule_id AS id,name,state,revision,source_profile_id AS profileId,
      target_queue_id AS queueId,topic_filter AS filter,predicate_json AS predicate
      FROM routing_rules r JOIN routing_rule_revisions v ON v.rule_id=r.rule_id AND v.revision=r.current_revision
      ORDER BY name, id LIMIT 100`
        )
        .all(),
      attempts: db
        .prepare<
          [],
          {
            id: string
            ruleId: string
            queueId: string
            state: string
            evaluatedAt: number
            reason: string | null
          }
        >(
          `SELECT route_id AS id,rule_id AS ruleId,queue_id AS queueId,state,
      evaluated_at_ms AS evaluatedAt,reason_code AS reason FROM route_attempts
      ORDER BY evaluated_at_ms DESC,route_id DESC LIMIT 100`
        )
        .all(),
    }),
    true
  )
}

export function createQueue(input: z.infer<typeof queueInput>) {
  const id = randomUUID()
  withDatabase((db) =>
    db
      .prepare(
        `INSERT INTO message_queues(queue_id,name,state,max_entries,max_bytes)
    VALUES (?,?,'enabled',?,?)`
      )
      .run(id, input.name, input.maxEntries, input.maxBytes)
  )
  return { id, ...input }
}

export function saveRule(
  input: z.infer<typeof ruleInput>,
  edit?: { id: string; revision: number }
) {
  return withDatabase((db) =>
    db
      .transaction(() => {
        getProfile(db, input.profileId)
        if (
          !db
            .prepare(
              "SELECT 1 FROM message_queues WHERE queue_id=? AND state<>'archived'"
            )
            .get(input.queueId)
        )
          throw new ApiError(404, "Queue not found")
        const id = edit?.id ?? randomUUID()
        const revision = (edit?.revision ?? 0) + 1
        const state = input.enabled ? "enabled" : "disabled"
        if (
          input.enabled &&
          db
            .prepare(
              `SELECT 1 FROM routing_rules r
      JOIN routing_rule_revisions v ON v.rule_id=r.rule_id AND v.revision=r.current_revision
      WHERE v.source_profile_id=? AND r.state='enabled' AND r.rule_id<>?
      LIMIT 1 OFFSET 15`
            )
            .get(input.profileId, id)
        )
          throw new ApiError(
            409,
            "At most 16 enabled routes are allowed per broker profile"
          )
        if (edit) {
          if (
            !db
              .prepare(
                "UPDATE routing_rules SET name=?,state=?,current_revision=? WHERE rule_id=? AND current_revision=? AND state<>'archived'"
              )
              .run(input.name, state, revision, id, edit.revision).changes
          )
            throw new ApiError(409, "Routing rule changed or no longer exists")
        } else {
          db.prepare("INSERT INTO routing_rules VALUES (?,?,?,?)").run(
            id,
            input.name,
            revision,
            state
          )
        }
        db.prepare(
          "INSERT INTO routing_rule_revisions VALUES (?,?,?,?,1,?,?,?)"
        ).run(
          id,
          revision,
          input.profileId,
          input.filter,
          JSON.stringify(input.predicate ?? null),
          input.queueId,
          Date.now()
        )
        return { id, revision, ...input }
      })
      .immediate()
  )
}

export function queueHead(queueId: string) {
  return withDatabase((db) => {
    if (
      !db.prepare("SELECT 1 FROM message_queues WHERE queue_id=?").get(queueId)
    )
      throw new ApiError(404, "Queue not found")
    const row = db
      .prepare<
        [string],
        {
          id: string
          routeId: string
          profileId: string
          topic: string
          payload: Buffer
          metadata: string
        }
      >(
        `SELECT entry_id AS id,route_id AS routeId,source_profile_id AS profileId,topic,payload,metadata_json AS metadata
      FROM queue_entries WHERE queue_id=? ORDER BY entry_seq LIMIT 1`
      )
      .get(queueId)
    if (!row) return null
    const { payload, metadata, ...entry } = row
    return {
      ...entry,
      base64: payload.toString("base64"),
      metadata: JSON.parse(metadata) as unknown,
    }
  }, true)
}

export function acknowledgeQueueHead(queueId: string, entryId: string) {
  withDatabase((db) => {
    const result = db
      .prepare(
        `DELETE FROM queue_entries WHERE queue_id=? AND entry_id=? AND entry_seq=(
      SELECT entry_seq FROM queue_entries WHERE queue_id=? ORDER BY entry_seq LIMIT 1
    )`
      )
      .run(queueId, entryId, queueId)
    if (!result.changes)
      throw new ApiError(
        409,
        "This entry is no longer at the head of the queue"
      )
  })
}

export function routeInbound(
  db: Sqlite,
  profileId: string,
  messageId: string,
  packet: { topic: string; payload: Buffer; qos: number; retain: boolean },
  observedAt: number
) {
  const rules = db
    .prepare<
      [string],
      {
        id: string
        revision: number
        filter: string
        predicate: string
        queueId: string
      }
    >(
      `SELECT r.rule_id AS id,v.revision,topic_filter AS filter,predicate_json AS predicate,target_queue_id AS queueId
    FROM routing_rules r JOIN routing_rule_revisions v ON v.rule_id=r.rule_id AND v.revision=r.current_revision
    WHERE r.state='enabled' AND v.source_profile_id=? AND EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='rules' AND enabled=1)
    ORDER BY r.rule_id`
    )
    .all(profileId)
  for (const rule of rules) {
    if (!matchesFilter(packet.topic, rule.filter)) continue
    const check = JSON.parse(rule.predicate) as z.infer<typeof predicate> | null
    if (check) {
      if (packet.payload.length > 16384) continue
      try {
        const text = new TextDecoder("utf-8", { fatal: true }).decode(
          packet.payload
        )
        if (
          scalarLiteral(extractJson(text, check.pointer)) !==
          scalarLiteral(check.literal)
        )
          continue
      } catch {
        continue
      }
    }
    const routeId = randomUUID()
    const reserved = db
      .prepare(
        `INSERT INTO route_attempts VALUES (?,?,?,?,?,?,'match_pending',?,NULL)
      ON CONFLICT(rule_id,rule_revision,source_profile_id,source_message_id) DO NOTHING`
      )
      .run(
        routeId,
        rule.id,
        rule.revision,
        profileId,
        rule.queueId,
        messageId,
        observedAt
      )
    if (!reserved.changes) continue
    try {
      db.prepare(
        `INSERT INTO queue_entries(entry_id,queue_id,route_id,source_profile_id,source_message_id,topic,payload,metadata_json,enqueued_at_ms)
        VALUES (?,?,?,?,?,?,?,?,?)`
      ).run(
        randomUUID(),
        rule.queueId,
        routeId,
        profileId,
        messageId,
        packet.topic,
        packet.payload,
        JSON.stringify({
          qos: packet.qos,
          retained: packet.retain,
          observedAt,
        }),
        observedAt
      )
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !("code" in error) ||
        !String(error.code).startsWith("SQLITE_CONSTRAINT")
      )
        throw error
      db.prepare(
        "UPDATE route_attempts SET state='failed',reason_code='queue_unavailable' WHERE route_id=?"
      ).run(routeId)
    }
  }
}
