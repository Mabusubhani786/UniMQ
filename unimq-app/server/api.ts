import { Hono } from "hono"
import { workbenchRoutes } from "./workbench/http.ts"
import { ApiError } from "./workbench/input.ts"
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

app.route("/", workbenchRoutes)
app.onError((error, c) => {
  c.header("Cache-Control", "no-store")
  if (error instanceof ApiError)
    return c.json({ error: error.message }, error.status)
  const code = "code" in error ? String(error.code) : ""
  if (code.startsWith("SQLITE_CONSTRAINT"))
    return c.json(
      {
        error:
          "The change conflicts with the current workbench state or quotas",
      },
      409
    )
  if (code.startsWith("SQLITE_"))
    return c.json({ error: "The workbench database is unavailable" }, 503)
  return c.json({ error: "The workbench operation failed" }, 500)
})

app.notFound((c) => c.json({ error: "Not found" }, 404))

export default app
