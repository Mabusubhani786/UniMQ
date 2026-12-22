import { z } from "zod"
import { ApiError } from "./input.ts"
import { getProfile, withDatabase } from "./profiles.ts"

const limit = z.number().int().min(1)
export const retentionInput = z.strictObject({
  maxCount: limit.max(100000),
  maxBytes: limit.max(512 * 1024 * 1024),
  perTopicCount: limit.max(100000),
  perTopicBytes: limit.max(512 * 1024 * 1024),
  maxAgeMs: limit.max(365 * 24 * 60 * 60 * 1000).nullable(),
})

export function retention(profileId: string) {
  return withDatabase((db) => {
    getProfile(db, profileId)
    return db
      .prepare(
        `SELECT storage_mode AS mode,max_count AS maxCount,max_bytes AS maxBytes,
      per_topic_max_count AS perTopicCount,per_topic_max_bytes AS perTopicBytes,max_age_ms AS maxAgeMs
      FROM history_profile_policy WHERE profile_id=?`
      )
      .get(profileId)
  }, true)
}

export function updateRetention(
  profileId: string,
  input: z.infer<typeof retentionInput>
) {
  try {
    withDatabase((db) => {
      getProfile(db, profileId)
      db.prepare(
        `UPDATE history_profile_policy SET
        max_count=?,max_bytes=?,per_topic_max_count=?,per_topic_max_bytes=?,max_age_ms=? WHERE profile_id=?`
      ).run(
        input.maxCount,
        input.maxBytes,
        input.perTopicCount,
        input.perTopicBytes,
        input.maxAgeMs,
        profileId
      )
    })
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      String(error.code).startsWith("SQLITE_CONSTRAINT")
    ) {
      throw new ApiError(
        409,
        "Existing retained history exceeds the new limit. Clear ordinary history before applying it."
      )
    }
    throw error
  }
  return retention(profileId)
}
