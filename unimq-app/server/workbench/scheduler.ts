import { randomUUID } from "node:crypto"
import { z } from "zod"
import { publish } from "./broker.ts"
import {
  ApiError,
  id,
  mqtt5Properties,
  payloadBytes,
  publication,
} from "./input.ts"
import { claimBrokerRuntime } from "./ownership.ts"
import { getProfile, withDatabase } from "./profiles.ts"

const graceMs = 30_000
const runtime = globalThis as typeof globalThis & {
  unimqScheduler?: ReturnType<typeof setInterval>
}
let running = false
export const scheduledInput = publication.omit({ requestId: true }).extend({
  profileId: id,
  dueAt: z.number().int().min(1).max(8_640_000_000_000_000),
  timezone: z
    .string()
    .min(1)
    .max(128)
    .refine((value) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: value })
        return true
      } catch {
        return false
      }
    }, "Expected a supported time zone"),
})

export function scheduledState() {
  return withDatabase(
    (db) => ({
      enabled: Boolean(
        db
          .prepare(
            "SELECT 1 FROM feature_gates WHERE feature_key='scheduler' AND enabled=1"
          )
          .get()
      ),
      records: db
        .prepare<
          [],
          {
            id: string
            profileId: string
            topic: string
            qos: number
            retain: number
            dueAt: number
            timezone: string
            state: string
            reason: string | null
            publishOperationId: string | null
          }
        >(
          `SELECT o.occurrence_id AS id,o.profile_id AS profileId,r.topic,r.qos,r.retain,
      o.due_at_ms AS dueAt,r.timezone_id AS timezone,o.state,o.reason_code AS reason,
      o.publish_operation_id AS publishOperationId
      FROM job_occurrences o JOIN scheduled_job_revisions r ON r.job_id=o.job_id AND r.revision=o.job_revision
      ORDER BY o.due_at_ms DESC,o.occurrence_id LIMIT 100`
        )
        .all(),
    }),
    true
  )
}

export function setSchedulerEnabled(enabled: boolean) {
  withDatabase((db) =>
    db
      .transaction(() => {
        if (enabled) claimBrokerRuntime(db)
        db.prepare(
          `UPDATE feature_gates SET enabled=?,approval_ref=?,updated_at_ms=? WHERE feature_key='scheduler'`
        ).run(
          Number(enabled),
          enabled ? "Q15 local operator" : null,
          Date.now()
        )
      })
      .immediate()
  )
  if (enabled) startScheduler()
  else {
    clearInterval(runtime.unimqScheduler)
    delete runtime.unimqScheduler
  }
  return { enabled }
}

export function schedulePublish(input: z.infer<typeof scheduledInput>) {
  const bytes = payloadBytes(input)
  if (input.retain && !bytes.length)
    throw new ApiError(
      400,
      "Retained clears require an immediate reviewed publish"
    )
  const created = withDatabase((db) =>
    db
      .transaction(() => {
        claimBrokerRuntime(db)
        const now = Date.now()
        if (input.dueAt <= now)
          throw new ApiError(400, "Choose a future publish time")
        const profile = getProfile(db, input.profileId)
        if (
          profile.protocol !== "5.0" &&
          Object.keys(input.properties ?? {}).length
        )
          throw new ApiError(400, "Publish properties require MQTT 5.0")
        const id = randomUUID()
        db.prepare("INSERT INTO scheduled_jobs VALUES (?,1,'enabled')").run(id)
        db.prepare(
          `INSERT INTO scheduled_job_revisions VALUES (?,1,?,?,?,?,?,?,?,?,?,NULL,?)`
        ).run(
          id,
          profile.id,
          profile.revision,
          input.topic,
          bytes,
          input.qos,
          Number(input.retain),
          JSON.stringify(input.properties ?? {}),
          input.dueAt,
          input.timezone,
          now
        )
        db.prepare(
          `INSERT INTO job_occurrences
      (occurrence_id,job_id,job_revision,profile_id,profile_revision,due_at_ms,state,updated_at_ms)
      VALUES (?,?,1,?,?,?,'pending',?)`
        ).run(id, id, profile.id, profile.revision, input.dueAt, now)
        return {
          id,
          profileId: profile.id,
          dueAt: input.dueAt,
          state: "pending",
        }
      })
      .immediate()
  )
  startScheduler()
  return created
}

export function cancelScheduled(id: string) {
  withDatabase((db) =>
    db
      .transaction(() => {
        if (
          !db
            .prepare(
              `UPDATE job_occurrences SET state='canceled',claim_token=NULL,claim_expires_at_ms=NULL,
      updated_at_ms=max(updated_at_ms,?) WHERE occurrence_id=? AND state IN ('pending','claimed')`
            )
            .run(Date.now(), id).changes
        )
          throw new ApiError(
            409,
            "The scheduled publish can no longer be canceled"
          )
        db.prepare(
          "UPDATE scheduled_jobs SET state='canceled' WHERE job_id=?"
        ).run(id)
      })
      .immediate()
  )
}

function claimDue() {
  return withDatabase((db) =>
    db
      .transaction(() => {
        const now = Date.now()
        const row = db
          .prepare<
            unknown[],
            {
              id: string
              profileId: string
              revision: number
              topic: string
              payload: Buffer
              qos: 0 | 1 | 2
              retain: number
              properties: string
              currentRevision: number | null
              lifecycle: string | null
              dueAt: number
            }
          >(
            `
      SELECT o.occurrence_id AS id,o.profile_id AS profileId,o.profile_revision AS revision,r.topic,r.payload,r.qos,r.retain,
      r.properties_json AS properties,p.current_revision AS currentRevision,p.lifecycle,o.due_at_ms AS dueAt
      FROM job_occurrences o JOIN scheduled_job_revisions r ON r.job_id=o.job_id AND r.revision=o.job_revision
      LEFT JOIN broker_profiles p ON p.profile_id=o.profile_id
      WHERE o.state='pending' AND o.due_at_ms<=? AND EXISTS(SELECT 1 FROM feature_gates WHERE feature_key='scheduler' AND enabled=1)
      ORDER BY o.due_at_ms,o.occurrence_id LIMIT 1`
          )
          .get(now)
        if (!row) return null
        if (
          row.dueAt < now - graceMs ||
          row.lifecycle !== "active" ||
          row.currentRevision !== row.revision
        ) {
          db.prepare(
            "UPDATE job_occurrences SET state='failed',reason_code=?,updated_at_ms=? WHERE occurrence_id=?"
          ).run(
            row.dueAt < now - graceMs
              ? "missed_manual_review"
              : "profile_changed",
            now,
            row.id
          )
          return null
        }
        const token = randomUUID()
        db.prepare(
          `UPDATE job_occurrences SET state='claimed',claim_token=?,claim_expires_at_ms=?,updated_at_ms=? WHERE occurrence_id=?`
        ).run(token, now + graceMs, now, row.id)
        return { ...row, token }
      })
      .immediate()
  )
}

async function tick() {
  if (running) return
  running = true
  try {
    const job = claimDue()
    if (!job) return
    let result: string
    try {
      const publication = await publish(
        job.profileId,
        {
          requestId: job.id,
          topic: job.topic,
          payload: job.payload.toString("base64"),
          encoding: "base64",
          qos: job.qos,
          retain: Boolean(job.retain),
          properties: mqtt5Properties.parse(JSON.parse(job.properties)),
        },
        { occurrenceId: job.id, token: job.token }
      )
      result = publication.state
    } catch {
      result = "error"
    }
    withDatabase((db) =>
      db
        .prepare(
          `UPDATE job_occurrences SET state=CASE
        WHEN state='submitted' AND ? IN ('sent','acknowledged') THEN 'completed'
        WHEN state='submitted' AND ?<>'failed' THEN 'unknown' ELSE 'failed' END,
      reason_code=CASE WHEN ? IN ('sent','acknowledged') THEN NULL ELSE 'manual_review' END,
      updated_at_ms=max(updated_at_ms,?) WHERE occurrence_id=? AND claim_token=? AND state IN ('claimed','submitted')`
        )
        .run(result, result, result, Date.now(), job.id, job.token)
    )
  } finally {
    running = false
  }
}

export function startScheduler() {
  if (runtime.unimqScheduler) return
  const active = withDatabase((db) =>
    db
      .transaction(() => {
        if (
          !db
            .prepare(
              "SELECT 1 FROM feature_gates WHERE feature_key='scheduler' AND enabled=1"
            )
            .get()
        )
          return false
        claimBrokerRuntime(db)
        const now = Date.now()
        db.prepare(
          `UPDATE job_occurrences SET state=CASE WHEN state='pending' THEN 'failed' ELSE 'unknown' END,
        reason_code='restart_manual_review',updated_at_ms=max(updated_at_ms,?)
      WHERE state IN ('claimed','submitted') OR (state='pending' AND due_at_ms<=?)`
        ).run(now, now)
        return true
      })
      .immediate()
  )
  if (!active) return
  const timer = setInterval(() => {
    void tick().catch(() => {
      /* An unprocessed claim is recovered for manual review. */
    })
  }, 500)
  timer.unref()
  runtime.unimqScheduler = timer
}
