"use server"

import { revalidatePath } from "next/cache"

import type { Resume } from "@/db/schema"
import { requireUser } from "@/lib/session"
import {
  createResumeSchema,
  updateResumeSchema,
} from "@/lib/validations/resume"
import {
  createResume,
  deleteResume,
  updateResume,
} from "@/server/services/resumes"
import type { ActionState } from "@/server/actions/types"

export async function createResumeAction(
  _prevState: ActionState<Resume> | null,
  formData: FormData
): Promise<ActionState<Resume>> {
  const user = await requireUser()

  const parsed = createResumeSchema.safeParse({
    title: formData.get("title"),
    content: formData.get("content"),
  })

  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }

  const resume = await createResume(user.id, parsed.data)
  revalidatePath("/resumes")

  return { ok: true, data: resume }
}

export async function updateResumeAction(
  _prevState: ActionState<Resume> | null,
  formData: FormData
): Promise<ActionState<Resume>> {
  const user = await requireUser()

  const id = formData.get("id")
  if (typeof id !== "string" || id.length === 0) {
    return { ok: false, error: "Missing resume id." }
  }

  const parsed = updateResumeSchema.safeParse({
    title: formData.get("title"),
    content: formData.get("content"),
  })

  if (!parsed.success) {
    return { ok: false, fieldErrors: parsed.error.flatten().fieldErrors }
  }

  const resume = await updateResume(user.id, id, parsed.data)
  if (!resume) {
    return { ok: false, error: "Resume not found." }
  }

  revalidatePath("/resumes")

  return { ok: true, data: resume }
}

export async function deleteResumeAction(
  id: string
): Promise<ActionState<{ id: string }>> {
  const user = await requireUser()

  const deleted = await deleteResume(user.id, id)
  if (!deleted) {
    return { ok: false, error: "Resume not found." }
  }

  revalidatePath("/resumes")

  return { ok: true, data: deleted }
}
