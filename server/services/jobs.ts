import "server-only"

import { and, desc, eq } from "drizzle-orm"

import { db } from "@/db"
import { jobDescriptions } from "@/db/schema"
import type {
  CreateJobDescriptionInput,
  UpdateJobDescriptionInput,
} from "@/lib/validations/job"

export function listJobDescriptions(userId: string) {
  return db
    .select()
    .from(jobDescriptions)
    .where(eq(jobDescriptions.userId, userId))
    .orderBy(desc(jobDescriptions.createdAt))
}

export async function getJobDescription(userId: string, id: string) {
  const [job] = await db
    .select()
    .from(jobDescriptions)
    .where(and(eq(jobDescriptions.id, id), eq(jobDescriptions.userId, userId)))
    .limit(1)

  return job ?? null
}

export async function createJobDescription(
  userId: string,
  input: CreateJobDescriptionInput
) {
  const [job] = await db
    .insert(jobDescriptions)
    .values({
      userId,
      title: input.title,
      company: input.company ?? null,
      description: input.description,
    })
    .returning()

  return job
}

export async function updateJobDescription(
  userId: string,
  id: string,
  input: UpdateJobDescriptionInput
) {
  const [job] = await db
    .update(jobDescriptions)
    .set({
      ...(input.title !== undefined && { title: input.title }),
      ...(input.company !== undefined && { company: input.company }),
      ...(input.description !== undefined && {
        description: input.description,
      }),
    })
    .where(and(eq(jobDescriptions.id, id), eq(jobDescriptions.userId, userId)))
    .returning()

  return job ?? null
}

export async function deleteJobDescription(userId: string, id: string) {
  const [deleted] = await db
    .delete(jobDescriptions)
    .where(and(eq(jobDescriptions.id, id), eq(jobDescriptions.userId, userId)))
    .returning({ id: jobDescriptions.id })

  return deleted ?? null
}
