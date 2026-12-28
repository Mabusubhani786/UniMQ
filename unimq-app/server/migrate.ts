import { closeSync, mkdirSync, openSync, readFileSync } from "node:fs"
import { dirname } from "node:path"
import { openDatabase, readSchemaVersion } from "./database.ts"

// Drop dependent tables first. The browser never writes these planned ledgers.
const unusedTables = [
  "export_manifest_items",
  "export_checkpoints",
  "export_segments",
  "export_profiles",
  "export_operations",
  "command_receipts",
  "metric_buckets",
  "topic_activity_buckets",
  "history_clear_operations",
  "publish_drafts",
  "recovery_incidents",
] as const

export function initializeDatabase(
  path: string,
  migrationSource: string | URL = new URL(
    "../app/database/UniMQ_Schema_v1.0.sql",
    import.meta.url
  )
) {
  const migration = readFileSync(/* turbopackIgnore: true */ migrationSource, "utf8")
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  closeSync(openSync(path, "a", 0o600))

  const sqlite = openDatabase(path, false)
  try {
    const isEmpty =
      sqlite.pragma("application_id", { simple: true }) === 0 &&
      sqlite.pragma("user_version", { simple: true }) === 0 &&
      !sqlite.prepare("SELECT 1 FROM sqlite_schema LIMIT 1").get()

    if (isEmpty) sqlite.exec(migration)

    const version = sqlite
      .transaction(() => {
        if (readSchemaVersion(sqlite) === 1) {
          for (const table of unusedTables) {
            if (sqlite.prepare(`SELECT 1 FROM "${table}" LIMIT 1`).get()) {
              throw new Error(
                `UniMQ migration preserved the database because ${table} contains records`
              )
            }
          }
          for (const table of unusedTables) {
            sqlite.exec(`DROP TABLE "${table}"`)
            sqlite
              .prepare("DELETE FROM auxiliary_usage WHERE domain=?")
              .run(table)
            sqlite
              .prepare("DELETE FROM auxiliary_budgets WHERE domain=?")
              .run(table)
          }
          sqlite
            .prepare(
              "INSERT INTO schema_migrations VALUES (2, 'slim_web_schema', ?)"
            )
            .run(Date.now())
          sqlite.pragma("user_version = 2")
        }
        if (
          sqlite.pragma("integrity_check", { simple: true }) !== "ok" ||
          sqlite.prepare("PRAGMA foreign_key_check").get()
        ) {
          throw new Error("UniMQ database failed its integrity checks")
        }
        return readSchemaVersion(sqlite)
      })
      .immediate()

    return { created: isEmpty, version }
  } catch (error) {
    if (sqlite.inTransaction) sqlite.exec("ROLLBACK")
    throw error
  } finally {
    sqlite.close()
  }
}
