import { z } from "zod"

export const createJobDescriptionSchema = z.object({
  title: z.string().trim().min(1).max(160),
  company: z.string().trim().max(160).nullish(),
  description: z.string().trim().min(1),
})

export const updateJobDescriptionSchema = createJobDescriptionSchema.partial()

export type CreateJobDescriptionInput = z.infer<
  typeof createJobDescriptionSchema
>
export type UpdateJobDescriptionInput = z.infer<
  typeof updateJobDescriptionSchema
>
