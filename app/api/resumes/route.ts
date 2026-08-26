import { NextResponse } from "next/server"

import { createResumeSchema } from "@/lib/validations/resume"
import { getApiUser } from "@/server/api/guard"
import { createResume, listResumes } from "@/server/services/resumes"

export async function GET() {
  const user = await getApiUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const resumes = await listResumes(user.id)
  return NextResponse.json({ data: resumes })
}

export async function POST(request: Request) {
  const user = await getApiUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await request.json()
  const parsed = createResumeSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const resume = await createResume(user.id, parsed.data)
  return NextResponse.json({ data: resume }, { status: 201 })
}
