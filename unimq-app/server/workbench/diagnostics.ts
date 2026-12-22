import { withDatabase, type Sqlite } from "./profiles.ts"

const retentionMs = 7 * 24 * 60 * 60 * 1000
const maxEvents = 1000

export function recordConnectionEvent(
  sqlite: Sqlite,
  profileId: string,
  reason: "connected" | "disconnected" | "broker_closed" | "connection_failed"
) {
  const now = Date.now()
  sqlite
    .prepare("DELETE FROM diagnostic_events WHERE at_ms < ?")
    .run(now - retentionMs)
  sqlite
    .prepare(
      `DELETE FROM diagnostic_events WHERE event_seq <=
      (SELECT event_seq FROM diagnostic_events ORDER BY event_seq DESC LIMIT 1 OFFSET ?)`
    )
    .run(maxEvents - 1)
  const failed = reason === "broker_closed" || reason === "connection_failed"
  sqlite
    .prepare(
      `INSERT INTO diagnostic_events (at_ms,profile_id,category,severity,reason_code)
     VALUES (?,?,?,?,?)`
    )
    .run(
      now,
      profileId,
      failed ? "network" : "lifecycle",
      failed ? "warn" : "info",
      reason
    )
}

export function redactedDiagnostics() {
  return withDatabase(
    (sqlite) => ({
      version: 1,
      events: sqlite
        .prepare(
          `SELECT at_ms AS time,category,severity,reason_code AS reason
       FROM diagnostic_events WHERE at_ms >= ? ORDER BY at_ms DESC,event_seq DESC LIMIT ?`
        )
        .all(Date.now() - retentionMs, maxEvents),
      captureGaps: sqlite
        .prepare(
          `SELECT from_ms AS time,reason_code AS reason,known_count AS count,unknown_loss AS unknownLoss
       FROM history_gaps WHERE from_ms >= ? ORDER BY gap_id DESC LIMIT ?`
        )
        .all(Date.now() - retentionMs, maxEvents),
    }),
    true
  )
}
