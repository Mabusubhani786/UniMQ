import assert from "node:assert/strict"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import Database from "better-sqlite3"
import app from "../server/api.ts"
import { initializeDatabase } from "../server/migrate.ts"

test("the slim schema initializes once and preserves existing data", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "unimq-test-"))
  const path = join(dir, "unimq.sqlite")

  assert.deepEqual(initializeDatabase(path), { created: true, version: 2 })
  assert.equal(existsSync(path), true)
  const migrationOne = readFileSync(
    new URL("../app/database/UniMQ_Schema_v1.0.sql", import.meta.url),
    "utf8"
  )
  const original = new Database(":memory:")
  try {
    original.exec(migrationOne)
    assert.equal(
      original
        .prepare(
          "SELECT COUNT(*) FROM pragma_table_list WHERE schema='main' AND name NOT GLOB 'sqlite_*' AND type='table'"
        )
        .pluck()
        .get(),
      71
    )
  } finally {
    original.close()
  }

  const sqlite = new Database(path)
  t.after(() => {
    sqlite.close()
    rmSync(dir, { recursive: true, force: true })
  })
  assert.equal(
    sqlite
      .prepare(
        "SELECT COUNT(*) FROM pragma_table_list WHERE schema='main' AND name NOT GLOB 'sqlite_*' AND type='table'"
      )
      .pluck()
      .get(),
    60
  )
  sqlite.exec(
    "INSERT INTO app_settings (setting_key, value_json, updated_at_ms) VALUES ('test', 'true', 0)"
  )

  assert.deepEqual(initializeDatabase(path), { created: false, version: 2 })
  assert.equal(
    sqlite
      .prepare("SELECT value_json FROM app_settings WHERE setting_key='test'")
      .pluck()
      .get(),
    "true"
  )
  assert.equal(
    sqlite
      .prepare("SELECT COUNT(*) FROM feature_gates WHERE enabled = 0")
      .pluck()
      .get(),
    5
  )
  assert.ok(
    sqlite
      .prepare(
        "SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='trg_profile_cas'"
      )
      .get()
  )
})

test("migration refuses an unrelated database and preserves its tables", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "unimq-test-"))
  const path = join(dir, "unrelated.sqlite")
  const sqlite = new Database(path)
  t.after(() => {
    sqlite.close()
    rmSync(dir, { recursive: true, force: true })
  })

  sqlite.exec(
    "CREATE TABLE other_app (label TEXT); INSERT INTO other_app VALUES ('keep')"
  )
  assert.throws(() => initializeDatabase(path), /Unsupported UniMQ database/)
  assert.equal(
    sqlite.prepare("SELECT label FROM other_app").pluck().get(),
    "keep"
  )
  assert.equal(sqlite.pragma("user_version", { simple: true }), 0)
})

test("GET /api/health reports SQLite readiness without creating a database", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "unimq-health-"))
  const path = join(dir, "unimq.sqlite")
  const originalPath = process.env.UNIMQ_DB_PATH
  process.env.UNIMQ_DB_PATH = path
  t.after(() => {
    if (originalPath === undefined) delete process.env.UNIMQ_DB_PATH
    else process.env.UNIMQ_DB_PATH = originalPath
    rmSync(dir, { recursive: true, force: true })
  })

  const unavailable = await app.request("/api/health")
  assert.equal(unavailable.status, 503)
  assert.equal(unavailable.headers.get("Cache-Control"), "no-store")
  assert.deepEqual(await unavailable.json(), {
    status: "unavailable",
    database: "unavailable",
  })
  assert.equal(existsSync(path), false)

  initializeDatabase(path)

  const sqlite = new Database(path)
  try {
    sqlite.exec(`
      CREATE TABLE health_test (id INTEGER PRIMARY KEY AUTOINCREMENT);
      CREATE VIEW health_test_view AS SELECT id FROM health_test;
    `)
    const expectedTables = sqlite
      .prepare(
        "SELECT name FROM sqlite_schema WHERE type = 'table' AND name <> 'sqlite_sequence' ORDER BY name"
      )
      .pluck()
      .all()

    const ready = await app.request("/api/health")
    assert.equal(ready.status, 200)
    assert.equal(ready.headers.get("Cache-Control"), "no-store")
    assert.deepEqual(await ready.json(), {
      status: "ok",
      database: "ready",
      schemaVersion: 2,
      tables: expectedTables,
    })
  } finally {
    sqlite.close()
  }
})

test("v1 upgrade keeps existing settings and refuses to drop populated ledgers", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "unimq-migrate-"))
  const path = join(dir, "unimq.sqlite")
  const sqlite = new Database(path)
  t.after(() => {
    sqlite.close()
    rmSync(dir, { recursive: true, force: true })
  })
  sqlite.exec(
    readFileSync(
      new URL("../app/database/UniMQ_Schema_v1.0.sql", import.meta.url),
      "utf8"
    )
  )
  sqlite.exec(`
    INSERT INTO app_settings VALUES ('kept', 'true', 1, 0);
    INSERT INTO recovery_incidents (incident_id, category, reason_code, state, detected_at_ms)
      VALUES ('retained', 'storage', 'fixture', 'open', 0);
  `)
  assert.throws(
    () => initializeDatabase(path),
    /recovery_incidents contains records/
  )
  assert.equal(sqlite.pragma("user_version", { simple: true }), 1)
  assert.equal(
    sqlite.prepare("SELECT incident_id FROM recovery_incidents").pluck().get(),
    "retained"
  )
  sqlite.exec("DELETE FROM recovery_incidents")
  assert.deepEqual(initializeDatabase(path), { created: false, version: 2 })
  assert.equal(
    sqlite
      .prepare("SELECT value_json FROM app_settings WHERE setting_key='kept'")
      .pluck()
      .get(),
    "true"
  )
  assert.ok(
    sqlite
      .prepare(
        "SELECT name FROM sqlite_schema WHERE name='connection_generations'"
      )
      .get()
  )
})
