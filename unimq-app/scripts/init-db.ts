import { databasePath } from "../server/database.ts"
import { initializeDatabase } from "../server/migrate.ts"

const path = databasePath()
const { created, version } = initializeDatabase(path)
console.log(
  `SQLite ${created ? "initialized" : "already initialized"} at ${path} (schema v${version})`
)
