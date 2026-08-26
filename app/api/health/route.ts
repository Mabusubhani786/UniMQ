import { sql } from "drizzle-orm"
import { NextResponse } from "next/server"

import { db } from "@/db"

export async function GET() {
  try {
    await db.run(sql`SELECT 1`)
    return NextResponse.json({ status: "ok", database: "ok" })
  } catch {
    return NextResponse.json(
      { status: "error", database: "error" },
      { status: 503 }
    )
  }
}
