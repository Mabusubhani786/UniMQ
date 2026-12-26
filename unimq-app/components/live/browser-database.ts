import initSqlJs, { type Database } from "sql.js"

let sqlite: ReturnType<typeof initSqlJs> | undefined
let storage: Promise<IDBDatabase> | undefined

function openSqlite() {
  sqlite ??= initSqlJs({
    locateFile: () => new URL("sql.js/dist/sql-wasm-browser.wasm", import.meta.url).href,
  }).catch((error) => {
    sqlite = undefined
    throw error
  })
  return sqlite
}

function openStorage() {
  storage ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("unimq-browser", 1)
    request.onupgradeneeded = () => request.result.createObjectStore("sqlite")
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch((error) => {
    storage = undefined
    throw error
  })
  return storage
}

const schema = `
  CREATE TABLE workspace (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    opened_at INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE TABLE setting (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
  CREATE TABLE profile (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    config TEXT NOT NULL
  ) STRICT;
  CREATE TABLE workspace_profile (
    workspace_id TEXT REFERENCES workspace(id) ON DELETE CASCADE,
    profile_id TEXT REFERENCES profile(id) ON DELETE CASCADE,
    PRIMARY KEY (workspace_id, profile_id)
  ) STRICT;
  PRAGMA user_version = 1;
`

function runSql<T>(
  engine: Awaited<ReturnType<typeof initSqlJs>>,
  bytes: Uint8Array | undefined,
  write: boolean,
  operation: (db: Database) => T
) {
  const db = new engine.Database(bytes)
  try {
    db.run("PRAGMA foreign_keys = ON")
    if (!bytes) db.run(schema)
    const version = db.exec("PRAGMA user_version")[0]?.values[0]?.[0]
    if (version !== 1) throw new Error("Unsupported workspace database version.")
    const result = operation(db)
    return { result, image: write || !bytes ? db.export() : undefined }
  } finally {
    db.close()
  }
}

// IndexedDB serializes the read, SQLite operation and snapshot write across tabs.
export async function browserDatabase<T>(
  write: boolean,
  operation: (db: Database) => T
): Promise<T> {
  const [engine, storage] = await Promise.all([openSqlite(), openStorage()])
  return new Promise((resolve, reject) => {
    const transaction = storage.transaction("sqlite", "readwrite")
    const files = transaction.objectStore("sqlite")
    const request = files.get("unimq.sqlite")
    let result: T
    let failure: unknown

    transaction.oncomplete = () => resolve(result)
    transaction.onabort = () => reject(failure ?? transaction.error)
    request.onsuccess = () => {
      try {
        const bytes = request.result as Uint8Array | undefined
        const update = runSql(engine, bytes, write, operation)
        result = update.result
        if (update.image) files.put(update.image, "unimq.sqlite")
      } catch (error) {
        failure = error
        transaction.abort()
      }
    }
  })
}
