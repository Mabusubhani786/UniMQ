import { NextResponse } from "next/server"

import { createJobDescriptionSchema } from "@/lib/validations/job"
import { getApiUser } from "@/server/api/guard"
import {
  createJobDescription,
  listJobDescriptions,
} from "@/server/services/jobs"

export async function GET() {
  const user = await getApiUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const jobs = await listJobDescriptions(user.id)
  return NextResponse.json({ data: jobs })
}

export async function POST(request: Request) {
  const user = await getApiUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await request.json()
  const parsed = createJobDescriptionSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const job = await createJobDescription(user.id, parsed.data)
  return NextResponse.json({ data: job }, { status: 201 })
}
