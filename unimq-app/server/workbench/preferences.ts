import { randomUUID } from "node:crypto"
import { z } from "zod"
import {
  autoExpandOptions,
  defaultTopicPreferences,
  topicOrderOptions,
} from "../../lib/topic-preferences.ts"
import {
  ApiError,
  mqtt5Properties,
  id,
  payloadBytes,
  publication,
} from "./input.ts"
import { getProfile, withDatabase, type Sqlite } from "./profiles.ts"

const name = z.string().trim().min(1).max(256)
export const workspaceInput = z.strictObject({
  name,
  profiles: z.array(id).max(100),
  activeProfile: id.optional(),
})
export const templateInput = publication
  .omit({ requestId: true })
  .extend({ name })
const preferenceValues = {
  theme: z.enum(["system", "dark", "light"]),
  autoExpand: z.literal(autoExpandOptions),
  topicOrder: z.enum(topicOrderOptions),
}
export const preferenceInput = z
  .strictObject(preferenceValues)
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide a preference")

const preferenceKeys = {
  theme: "web_theme",
  autoExpand: "topic_auto_expand",
  topicOrder: "topic_order",
} as const

const storedPreferences = z.object({
  theme: preferenceValues.theme.catch("system"),
  autoExpand: preferenceValues.autoExpand.catch(
    defaultTopicPreferences.autoExpand
  ),
  topicOrder: preferenceValues.topicOrder.catch(
    defaultTopicPreferences.topicOrder
  ),
})

export function workspaces() {
  return withDatabase(
    (db) =>
      db
        .prepare(
          `SELECT workspace_id AS id,name, revision,
    json_extract(view_state_json, '$.activeProfile') AS activeProfile,
    (SELECT count(*) FROM workspace_profiles p WHERE p.workspace_id=w.workspace_id) AS profileCount
    FROM workspaces w ORDER BY last_opened_ms DESC, workspace_id LIMIT 100`
        )
        .all() as {
        id: string
        name: string
        activeProfile: string | null
        profileCount: number
      }[],
    true
  )
}

export function saveWorkspace(
  input: z.infer<typeof workspaceInput>,
  workspaceId = randomUUID() as string
) {
  return withDatabase((db) =>
    db
      .transaction(() => {
        const profileIds = [...new Set(input.profiles)]
        for (const profile of profileIds) getProfile(db, profile)
        if (input.activeProfile && !profileIds.includes(input.activeProfile))
          throw new ApiError(400, "Active profile must belong to the workspace")
        db.prepare(
          `INSERT INTO workspaces VALUES (?, ?, 1, ?, ?) ON CONFLICT(workspace_id) DO UPDATE SET
      name=excluded.name,revision=workspaces.revision+1,last_opened_ms=excluded.last_opened_ms,
      view_state_json=excluded.view_state_json`
        ).run(
          workspaceId,
          input.name,
          Date.now(),
          JSON.stringify({ activeProfile: input.activeProfile })
        )
        const insert =
          db.prepare(`INSERT INTO workspace_profiles VALUES (?, ?, ?) ON CONFLICT(workspace_id,profile_id)
      DO UPDATE SET sort_order=excluded.sort_order`)
        profileIds.forEach((profileId, index) =>
          insert.run(workspaceId, profileId, index)
        )
        db.prepare(
          "DELETE FROM workspace_profiles WHERE workspace_id=? AND profile_id NOT IN (SELECT value FROM json_each(?))"
        ).run(workspaceId, JSON.stringify(profileIds))
        return { id: workspaceId, ...input, profiles: profileIds }
      })
      .immediate()
  )
}

export function workspace(workspaceId: string) {
  return withDatabase((db) => {
    const row = db
      .prepare(
        `SELECT workspace_id AS id,name,revision,json_extract(view_state_json, '$.activeProfile') AS activeProfile
      FROM workspaces WHERE workspace_id=?`
      )
      .get(workspaceId)
    if (!row) throw new ApiError(404, "Workspace not found")
    const profiles = db
      .prepare(
        "SELECT profile_id AS id FROM workspace_profiles WHERE workspace_id=? ORDER BY sort_order"
      )
      .all(workspaceId) as { id: string }[]
    return { ...row, profiles: profiles.map(({ id }) => id) }
  }, true)
}

export function deleteWorkspace(workspaceId: string) {
  withDatabase((db) =>
    db
      .transaction(() => {
        const { changes } = db
          .prepare("DELETE FROM workspaces WHERE workspace_id=?")
          .run(workspaceId)
        if (!changes) throw new ApiError(404, "Workspace not found")

        db.prepare(
          "DELETE FROM app_settings WHERE setting_key='active_workspace' AND value_json=?"
        ).run(JSON.stringify(workspaceId))
      })
      .immediate()
  )
}

export function activeWorkspace() {
  return (
    withDatabase(
      (db) =>
        db
          .prepare(
            `
    SELECT w.workspace_id AS id, w.name, p.profile_id AS activeProfile
    FROM app_settings s JOIN workspaces w ON w.workspace_id=json_extract(s.value_json, '$')
    LEFT JOIN workspace_profiles m ON m.workspace_id=w.workspace_id
      AND m.profile_id=json_extract(w.view_state_json, '$.activeProfile')
    LEFT JOIN broker_profiles p ON p.profile_id=m.profile_id AND p.lifecycle='active'
    WHERE s.setting_key='active_workspace'
  `
          )
          .get() as
          | { id: string; name: string; activeProfile: string | null }
          | undefined,
      true
    ) ?? null
  )
}

export function openWorkspace(workspaceId: string) {
  withDatabase((db) =>
    db
      .transaction(() => {
        const now = Date.now()
        if (
          !db
            .prepare(
              "UPDATE workspaces SET last_opened_ms=? WHERE workspace_id=?"
            )
            .run(now, workspaceId).changes
        )
          throw new ApiError(404, "Workspace not found")
        db.prepare(
          `INSERT INTO app_settings VALUES ('active_workspace',?,1,?)
      ON CONFLICT(setting_key) DO UPDATE SET value_json=excluded.value_json,
      revision=app_settings.revision+1,updated_at_ms=excluded.updated_at_ms`
        ).run(JSON.stringify(workspaceId), now)
      })
      .immediate()
  )
  return activeWorkspace()
}

function readPreferences(db: Sqlite) {
  const rows = db
    .prepare<[string, string, string], { key: string; value: string }>(
      `SELECT setting_key AS key, value_json AS value FROM app_settings
       WHERE setting_key IN (?, ?, ?)`
    )
    .all(
      preferenceKeys.theme,
      preferenceKeys.autoExpand,
      preferenceKeys.topicOrder
    )
  const values = new Map(
    rows.map(({ key, value }) => [key, JSON.parse(value) as unknown])
  )
  return storedPreferences.parse({
    theme: values.get(preferenceKeys.theme),
    autoExpand: values.get(preferenceKeys.autoExpand),
    topicOrder: values.get(preferenceKeys.topicOrder),
  })
}

export function preferences() {
  return withDatabase(readPreferences, true)
}

export function setPreferences(input: z.infer<typeof preferenceInput>) {
  return withDatabase((db) =>
    db
      .transaction(() => {
        const write = db.prepare<[string, string, number]>(
          `INSERT INTO app_settings VALUES (?, ?, 1, ?) ON CONFLICT(setting_key)
           DO UPDATE SET value_json=excluded.value_json,revision=app_settings.revision+1,updated_at_ms=excluded.updated_at_ms`
        )
        const time = Date.now()
        for (const field of Object.keys(
          preferenceKeys
        ) as (keyof typeof preferenceKeys)[]) {
          const value = input[field]
          if (value !== undefined)
            write.run(preferenceKeys[field], JSON.stringify(value), time)
        }
        return readPreferences(db)
      })
      .immediate()
  )
}

export function templates(profileId: string) {
  return withDatabase((db) => {
    getProfile(db, profileId)
    return db
      .prepare(
        `SELECT template_id AS id,name,topic,qos,retain,length(payload) AS bytes FROM publish_templates
      WHERE profile_id=? ORDER BY name,template_id LIMIT 100`
      )
      .all(profileId) as {
      id: string
      name: string
      topic: string
      qos: number
      retain: number
      bytes: number
    }[]
  }, true)
}

export function template(profileId: string, templateId: string) {
  return withDatabase((db) => {
    const row = db
      .prepare(
        `SELECT template_id AS id,name,topic,qos,retain,payload,properties_json AS propertiesJson FROM publish_templates
      WHERE profile_id=? AND template_id=?`
      )
      .get(profileId, templateId) as
      | {
          payload: Buffer
          propertiesJson: string
          qos: 0 | 1 | 2
          retain: number
          topic: string
          name: string
        }
      | undefined
    if (!row) throw new ApiError(404, "Publish template not found")
    const { propertiesJson, ...record } = row
    return {
      ...record,
      properties: mqtt5Properties.parse(JSON.parse(propertiesJson)),
      payload: row.payload.toString("base64"),
      encoding: "base64" as const,
      retain: Boolean(row.retain),
    }
  }, true)
}

export function saveTemplate(
  profileId: string,
  input: z.infer<typeof templateInput>
) {
  const payload = payloadBytes(input)
  return withDatabase((db) => {
    getProfile(db, profileId)
    const id = randomUUID()
    db.prepare(
      `INSERT INTO publish_templates
      (profile_id,template_id,name,topic,payload,encoding,qos,retain,properties_json) VALUES (?,?,?,?,?,?,?,?,?)`
    ).run(
      profileId,
      id,
      input.name,
      input.topic,
      payload,
      input.encoding,
      input.qos,
      Number(input.retain),
      JSON.stringify(input.properties ?? {})
    )
    return { id }
  })
}
