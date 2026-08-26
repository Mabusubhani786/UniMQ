import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

import { updateResumeSchema } from "@/lib/validations/resume"
import { getApiUser } from "@/server/api/guard"
import {
  deleteResume,
  getResume,
  updateResume,
} from "@/server/services/resumes"

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(_request: NextRequest, ctx: RouteContext) {
  const user = await getApiUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await ctx.params
  const resume = await getResume(user.id, id)
  if (!resume) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  return NextResponse.json({ data: resume })
}

export async function PATCH(request: NextRequest, ctx: RouteContext) {
  const user = await getApiUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await ctx.params
  const body = await request.json()
  const parsed = updateResumeSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const resume = await updateResume(user.id, id, parsed.data)
  if (!resume) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  return NextResponse.json({ data: resume })
}

export async function DELETE(_request: NextRequest, ctx: RouteContext) {
  const user = await getApiUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await ctx.params
  const deleted = await deleteResume(user.id, id)
  if (!deleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  return NextResponse.json({ data: deleted })
}
