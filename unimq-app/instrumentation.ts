import { PHASE_PRODUCTION_BUILD } from "next/constants"

export async function register() {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return

  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { databasePath } = await import("./server/database")
    const { initializeDatabase } = await import("./server/migrate")
    initializeDatabase(databasePath(), "app/database/UniMQ_Schema_v1.0.sql")
  }
}
