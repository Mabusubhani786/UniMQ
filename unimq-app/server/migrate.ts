import { closeSync, mkdirSync, openSync, readFileSync } from "node:fs"
import { dirname } from "node:path"
import { openDatabase, readSchemaVersion } from "./database.ts"

export function initializeDatabase(path: string) {
  const migration = readFileSync(
    new URL("../app/database/UniMQ_Schema_v1.0.sql", import.meta.url),
    "utf8"
  )
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  closeSync(openSync(path, "a", 0o600))

  const sqlite = openDatabase(path, false)
  try {
    const isEmpty =
      sqlite.pragma("application_id", { simple: true }) === 0 &&
      sqlite.pragma("user_version", { simple: true }) === 0 &&
      !sqlite.prepare("SELECT 1 FROM sqlite_schema LIMIT 1").get()

    if (isEmpty) sqlite.exec(migration)

    const version = readSchemaVersion(sqlite)
    if (
      sqlite.pragma("integrity_check", { simple: true }) !== "ok" ||
      sqlite.prepare("PRAGMA foreign_key_check").get()
    ) {
      throw new Error("UniMQ database failed its integrity checks")
    }

    return { created: isEmpty, version }
  } catch (error) {
    if (sqlite.inTransaction) sqlite.exec("ROLLBACK")
    throw error
  } finally {
    sqlite.close()
  }
}
