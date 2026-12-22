import { Hono } from "hono"
import {
  databasePath,
  openDatabase,
  readSchemaVersion,
  readTableNames,
} from "./database.ts"

const app = new Hono().basePath("/api").get("/health", (c) => {
  c.header("Cache-Control", "no-store")

  try {
    const sqlite = openDatabase(databasePath(), true)
    try {
      const schemaVersion = readSchemaVersion(sqlite)
      const tables = readTableNames(sqlite)
      return c.json(
        { status: "ok", database: "ready", schemaVersion, tables },
        200
      )
    } finally {
      sqlite.close()
    }
  } catch {
    return c.json({ status: "unavailable", database: "unavailable" }, 503)
  }
})

app.notFound((c) => c.json({ error: "Not found" }, 404))

export default app
