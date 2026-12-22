import { randomUUID } from "node:crypto"
import { z } from "zod"
import { ApiError, subscription } from "./input.ts"
import { changeSubscription } from "./broker.ts"
import { getProfile, withDatabase } from "./profiles.ts"

export const presetInput = z
  .strictObject({
    name: z.string().trim().min(1).max(256),
    filters: z.array(subscription).min(1).max(50),
  })
  .refine(
    ({ filters }) =>
      new Set(filters.map((item) => item.filter)).size === filters.length,
    "A preset must contain unique filters"
  )

export function presets(profileId: string) {
  return withDatabase((db) => {
    getProfile(db, profileId)
    return db
      .prepare(
        `SELECT p.preset_id AS id,p.name,
      (SELECT count(*) FROM subscription_preset_items i WHERE i.profile_id=p.profile_id AND i.preset_id=p.preset_id) AS filters
      FROM subscription_presets p WHERE p.profile_id=? ORDER BY p.name,p.preset_id LIMIT 100`
      )
      .all(profileId)
  }, true)
}

export function savePreset(
  profileId: string,
  input: z.infer<typeof presetInput>
) {
  return withDatabase((db) =>
    db
      .transaction(() => {
        getProfile(db, profileId)
        const id = randomUUID()
        db.prepare("INSERT INTO subscription_presets VALUES (?,?,?)").run(
          profileId,
          id,
          input.name
        )
        const add = db.prepare(
          "INSERT INTO subscription_preset_items VALUES (?,?,?,?,?)"
        )
        for (const { filter, qos, ...options } of input.filters)
          add.run(profileId, id, filter, qos, JSON.stringify(options))
        return { id, name: input.name, filters: input.filters }
      })
      .immediate()
  )
}

export async function applyPreset(profileId: string, presetId: string) {
  const filters = withDatabase((db) => {
    if (
      !db
        .prepare(
          "SELECT 1 FROM subscription_presets WHERE profile_id=? AND preset_id=?"
        )
        .get(profileId, presetId)
    ) {
      throw new ApiError(404, "Subscription preset not found")
    }
    return db
      .prepare(
        "SELECT filter,qos,options_json AS options FROM subscription_preset_items WHERE profile_id=? AND preset_id=? ORDER BY filter"
      )
      .all(profileId, presetId) as {
      filter: string
      qos: number
      options: string
    }[]
  }, true)
  const outcomes = []
  for (const { filter, qos, options } of filters) {
    const input = subscription.safeParse({
      ...JSON.parse(options),
      filter,
      qos,
    })
    if (!input.success) {
      outcomes.push({ filter, outcome: "invalid" })
      continue
    }
    try {
      await changeSubscription(profileId, input.data)
      outcomes.push({ filter, outcome: "accepted" })
    } catch (error) {
      outcomes.push({
        filter,
        outcome: "unconfirmed",
        message:
          error instanceof ApiError
            ? error.message
            : "The subscription could not be recorded",
      })
    }
  }
  return outcomes
}
