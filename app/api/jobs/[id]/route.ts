import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

import { updateJobDescriptionSchema } from "@/lib/validations/job"
import { getApiUser } from "@/server/api/guard"
import {
  deleteJobDescription,
  getJobDescription,
  updateJobDescription,
} from "@/server/services/jobs"

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(_request: NextRequest, ctx: RouteContext) {
  const user = await getApiUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await ctx.params
  const job = await getJobDescription(user.id, id)
  if (!job) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  return NextResponse.json({ data: job })
}

export async function PATCH(request: NextRequest, ctx: RouteContext) {
  const user = await getApiUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await ctx.params
  const body = await request.json()
  const parsed = updateJobDescriptionSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const job = await updateJobDescription(user.id, id, parsed.data)
  if (!job) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  return NextResponse.json({ data: job })
}

export async function DELETE(_request: NextRequest, ctx: RouteContext) {
  const user = await getApiUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await ctx.params
  const deleted = await deleteJobDescription(user.id, id)
  if (!deleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  return NextResponse.json({ data: deleted })
}
