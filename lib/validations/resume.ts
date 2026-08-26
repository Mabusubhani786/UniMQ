import { z } from "zod"

export const createResumeSchema = z.object({
  title: z.string().trim().min(1).max(160),
  content: z.string().trim().min(1),
  sourceFileName: z.string().trim().max(255).nullish(),
  sourceMimeType: z.string().trim().max(100).nullish(),
})

export const updateResumeSchema = createResumeSchema.partial()

export type CreateResumeInput = z.infer<typeof createResumeSchema>
export type UpdateResumeInput = z.infer<typeof updateResumeSchema>
