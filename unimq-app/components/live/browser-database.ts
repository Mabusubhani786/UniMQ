import initSqlJs, { type Database } from "sql.js"

let storage: Promise<[Awaited<ReturnType<typeof initSqlJs>>, IDBDatabase]> | undefined

function openStorage() {
  storage ??= Promise.all([
    initSqlJs({
      locateFile: () => new URL("sql.js/dist/sql-wasm-browser.wasm", import.meta.url).href,
    }),
    new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("unimq-browser", 1)
      request.onupgradeneeded = () => request.result.createObjectStore("sqlite")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    }),
  ]).catch((error) => {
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

// IndexedDB serializes the read, SQLite operation and snapshot write across tabs.
export async function browserDatabase<T>(
  write: boolean,
  operation: (db: Database) => T
): Promise<T> {
  const [sqlite, storage] = await openStorage()
  return new Promise((resolve, reject) => {
    const transaction = storage.transaction("sqlite", "readwrite")
    const files = transaction.objectStore("sqlite")
    const request = files.get("unimq.sqlite")
    let result: T
    let failure: unknown

    transaction.oncomplete = () => resolve(result)
    transaction.onabort = () => reject(failure ?? transaction.error)
    request.onsuccess = () => {
      let db: Database | undefined
      try {
        const bytes = request.result as Uint8Array | undefined
        db = new sqlite.Database(bytes)
        db.run("PRAGMA foreign_keys = ON")
        if (!bytes) db.run(schema)
        const version = db.exec("PRAGMA user_version")[0]?.values[0]?.[0]
        if (version !== 1) throw new Error("Unsupported browser workspace database version.")
        result = operation(db)
        if (write || !bytes) files.put(db.export(), "unimq.sqlite")
      } catch (error) {
        failure = error
        transaction.abort()
      } finally {
        db?.close()
      }
    }
  })
}
