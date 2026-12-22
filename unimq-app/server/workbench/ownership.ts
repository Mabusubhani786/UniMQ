import { ApiError } from "./input.ts"
import type { Sqlite } from "./profiles.ts"

function processExists(pid: number) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return !(
      error instanceof Error &&
      "code" in error &&
      error.code === "ESRCH"
    )
  }
}

export function claimBrokerRuntime(db: Sqlite) {
  const row = db
    .prepare(
      "SELECT json_extract(value_json, '$') AS pid FROM app_settings WHERE setting_key='broker_runtime_pid'"
    )
    .get() as { pid: number } | undefined
  if (row?.pid === process.pid) return
  if (
    row &&
    (!Number.isSafeInteger(row.pid) || row.pid < 1 || processExists(row.pid))
  ) {
    throw new ApiError(409, "Another local process owns the broker runtime")
  }
  const time = Date.now()
  db.prepare(
    `UPDATE publish_operations SET state='unknown',reason_code='runtime_restarted',updated_at_ms=max(updated_at_ms,?)
    WHERE state IN ('reserved','submitted')`
  ).run(time)
  db.prepare(
    `UPDATE subscription_batch_items SET state='unknown' WHERE state='pending'`
  ).run()
  db.prepare(
    `UPDATE subscription_batches SET state='unknown' WHERE state='pending'`
  ).run()
  db.prepare(
    `UPDATE connection_generations SET state='failed',reason_code='runtime_restarted',ended_at_ms=max(started_at_ms,?)
    WHERE ended_at_ms IS NULL`
  ).run(time)
  db.prepare(
    "UPDATE mqtt_sessions SET state='disconnected' WHERE state='active'"
  ).run()
  db.prepare(
    `INSERT INTO app_settings VALUES ('broker_runtime_pid',?,1,?) ON CONFLICT(setting_key) DO UPDATE SET
    value_json=excluded.value_json,revision=app_settings.revision+1,updated_at_ms=excluded.updated_at_ms`
  ).run(JSON.stringify(process.pid), time)
}
