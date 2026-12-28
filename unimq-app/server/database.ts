import Database from "better-sqlite3"
import { eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/better-sqlite3"
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"
import { resolve } from "node:path"

export const applicationId = 0x554e4d51
export const schemaVersion = 2
const migrationNames = { 1: "initial_schema", 2: "slim_web_schema" } as const

// Migration 001 owns the physical schema, including its constraints and triggers.
const schemaMigrations = sqliteTable("schema_migrations", {
  version: integer().primaryKey(),
  name: text().notNull(),
  appliedAtMs: integer("applied_at_ms").notNull(),
})

export function databasePath() {
  return resolve(/* turbopackIgnore: true */ process.env.UNIMQ_DB_PATH?.trim() || ".data/unimq.sqlite")
}

export function openDatabase(path: string, readonly: boolean) {
  const sqlite = new Database(path, {
    readonly,
    fileMustExist: true,
    timeout: 1000,
  })
  try {
    sqlite.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA trusted_schema = OFF;
      PRAGMA recursive_triggers = ON;
      PRAGMA synchronous = FULL;
      PRAGMA temp_store = MEMORY;
    `)
    return sqlite
  } catch (error) {
    sqlite.close()
    throw error
  }
}

export function readSchemaVersion(sqlite: Database.Database) {
  const version = sqlite.pragma("user_version", { simple: true })
  if (
    sqlite.pragma("application_id", { simple: true }) !== applicationId ||
    (version !== 1 && version !== schemaVersion)
  ) {
    throw new Error("Unsupported UniMQ database identity or version")
  }

  const db = drizzle(sqlite)
  const migration = db
    .select({ name: schemaMigrations.name })
    .from(schemaMigrations)
    .where(eq(schemaMigrations.version, version))
    .get()

  if (migration?.name !== migrationNames[version]) {
    throw new Error("Missing UniMQ migration record")
  }

  return version
}

export function readTableNames(sqlite: Database.Database) {
  return drizzle(sqlite)
    .all<{ name: string }>(
      sql`
      SELECT name FROM pragma_table_list
      WHERE schema = 'main'
        AND type IN ('table', 'virtual')
        AND name NOT GLOB 'sqlite_*'
      ORDER BY name
    `
    )
    .map(({ name }) => name)
}
