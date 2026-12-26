import initSqlJs, { type Database } from "sql.js"

import { invoke, isTauri } from "@tauri-apps/api/core"

let sqlite: ReturnType<typeof initSqlJs> | undefined
let storage: Promise<IDBDatabase> | undefined

function openDesktopSqlite() {
  // Monterey's WebView requires unsafe-eval for WASM even with wasm-unsafe-eval.
  // The packaged asm.js build runs under the existing script policy.
  return new Promise<Awaited<ReturnType<typeof initSqlJs>>>((resolve, reject) => {
    const script = document.createElement("script")
    script.src = new URL("sql.js/dist/sql-asm.js", import.meta.url).href
    script.onload = () => {
      script.remove()
      const initialize = (window as Window & { initSqlJs?: typeof initSqlJs }).initSqlJs
      if (!initialize) {
        reject(new Error("The packaged SQLite runtime could not start."))
        return
      }
      resolve(initialize())
    }
    script.onerror = () => {
      script.remove()
      reject(new Error("The packaged SQLite runtime could not load."))
    }
    document.head.append(script)
  })
}

function openSqlite(desktop = false) {
  sqlite ??= (desktop
    ? openDesktopSqlite()
    : initSqlJs({
        locateFile: () => new URL("sql.js/dist/sql-wasm-browser.wasm", import.meta.url).href,
      })
  ).catch((error) => {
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

async function waitForDesktopStorage() {
  for (let attempt = 0; attempt < 100; attempt++) {
    const { state, reason } = await invoke<{ state: string; reason?: string }>("storage_readiness")
    if (state === "ready") return
    if (state === "error") throw new Error(reason ?? "Encrypted workspace storage is unavailable.")
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  throw new Error("Encrypted workspace storage is still opening.")
}

async function desktopDatabase<T>(
  write: boolean,
  operation: (db: Database) => T
) {
  if (!isTauri()) throw new Error("Open UniMQ from the desktop application.")
  const [engine] = await Promise.all([openSqlite(true), waitForDesktopStorage()])
  for (let attempt = 0; attempt < 4; attempt++) {
    const snapshot = await invoke<[number, number[]] | null>("workbench_snapshot")
    const bytes = snapshot ? Uint8Array.from(snapshot[1]) : undefined
    const { result, image } = runSql(engine, bytes, write, operation)
    if (!image || await invoke<boolean>("save_workbench_snapshot", {
      revision: snapshot?.[0] ?? 0,
      image: Array.from(image),
    })) return result
  }
  throw new Error("Workspace storage changed while saving. Try again.")
}

// IndexedDB serializes the read, SQLite operation and snapshot write across tabs.
export async function browserDatabase<T>(
  write: boolean,
  operation: (db: Database) => T
): Promise<T> {
  if (document.documentElement.hasAttribute("data-client-workbench")) {
    return desktopDatabase(write, operation)
  }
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
