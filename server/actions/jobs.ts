"use server"

import { revalidatePath } from "next/cache"

import type { JobDescription } from "@/db/schema"
import { requireUser } from "@/lib/session"
import {
  createJobDescriptionSchema,
  updateJobDescriptionSchema,
} from "@/lib/validations/job"
import type { ActionState } from "@/server/actions/types"
import {
  createJobDescription,
  deleteJobDescription,
  updateJobDescription,
} from "@/server/services/jobs"

export async function createJobAction(
  _prevState: ActionState<JobDescription> | null,
  formData: FormData
): Promise<ActionState<JobDescription>> {
  const user = await requireUser()

  const parsed = createJobDescriptionSchema.safeParse({
    title: formData.get("title"),
    company: formData.get("company"),
    description: formData.get("description"),
  })

  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }

  const job = await createJobDescription(user.id, parsed.data)
  revalidatePath("/jobs")

  return { ok: true, data: job }
}

export async function updateJobAction(
  _prevState: ActionState<JobDescription> | null,
  formData: FormData
): Promise<ActionState<JobDescription>> {
  const user = await requireUser()

  const id = formData.get("id")
  if (typeof id !== "string" || id.length === 0) {
    return { ok: false, error: "Missing job description id." }
  }

  const parsed = updateJobDescriptionSchema.safeParse({
    title: formData.get("title"),
    company: formData.get("company"),
    description: formData.get("description"),
  })

  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }

  const job = await updateJobDescription(user.id, id, parsed.data)
  if (!job) {
    return { ok: false, error: "Job description not found." }
  }

  revalidatePath("/jobs")

  return { ok: true, data: job }
}

export async function deleteJobAction(
  id: string
): Promise<ActionState<{ id: string }>> {
  const user = await requireUser()

  const deleted = await deleteJobDescription(user.id, id)
  if (!deleted) {
    return { ok: false, error: "Job description not found." }
  }

  revalidatePath("/jobs")

  return { ok: true, data: deleted }
}
