import { PHASE_PRODUCTION_BUILD } from "next/constants"
import { isVercelDeployment } from "./lib/deployment"

export async function register() {
  if (isVercelDeployment() || process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD)
    return

  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { databasePath } = await import("./server/database")
    const { initializeDatabase } = await import("./server/migrate")
    initializeDatabase(databasePath(), "app/database/UniMQ_Schema_v1.0.sql")
    if (process.env.UNIMQ_DESKTOP_SERVER === "1")
      console.log("UniMQ desktop server initialized")
  }
}
