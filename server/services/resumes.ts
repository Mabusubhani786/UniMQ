import "server-only"

import { and, desc, eq } from "drizzle-orm"

import { db } from "@/db"
import { resumes } from "@/db/schema"
import type {
  CreateResumeInput,
  UpdateResumeInput,
} from "@/lib/validations/resume"

export function listResumes(userId: string) {
  return db
    .select()
    .from(resumes)
    .where(eq(resumes.userId, userId))
    .orderBy(desc(resumes.createdAt))
}

export async function getResume(userId: string, id: string) {
  const [resume] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
    .limit(1)

  return resume ?? null
}

export async function createResume(userId: string, input: CreateResumeInput) {
  const [resume] = await db
    .insert(resumes)
    .values({
      userId,
      title: input.title,
      content: input.content,
      sourceFileName: input.sourceFileName ?? null,
      sourceMimeType: input.sourceMimeType ?? null,
    })
    .returning()

  return resume
}

export async function updateResume(
  userId: string,
  id: string,
  input: UpdateResumeInput
) {
  const [resume] = await db
    .update(resumes)
    .set({
      ...(input.title !== undefined && { title: input.title }),
      ...(input.content !== undefined && { content: input.content }),
      ...(input.sourceFileName !== undefined && {
        sourceFileName: input.sourceFileName,
      }),
      ...(input.sourceMimeType !== undefined && {
        sourceMimeType: input.sourceMimeType,
      }),
    })
    .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
    .returning()

  return resume ?? null
}

export async function deleteResume(userId: string, id: string) {
  const [deleted] = await db
    .delete(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
    .returning({ id: resumes.id })

  return deleted ?? null
}
