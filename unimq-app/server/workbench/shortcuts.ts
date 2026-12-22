import { z } from "zod"
import {
  commands,
  defaultShortcuts,
  type Command,
  type Shortcuts,
} from "../../lib/shortcuts.ts"
import { ApiError } from "./input.ts"
import { withDatabase } from "./profiles.ts"

const commandNames = Object.keys(commands) as Command[]
export const shortcutInput = z.partialRecord(
  z.enum(commandNames),
  z
    .string()
    .regex(
      /^Mod\+(?:K|Shift\+[A-Z])$/,
      "Use Mod+K or Mod+Shift with one letter"
    )
    .nullable()
)

export function readShortcuts() {
  return withDatabase((db) => {
    const records = db
      .prepare(
        "SELECT command_key AS command,normalized_chord AS chord FROM keyboard_shortcuts"
      )
      .all() as { command: string; chord: string }[]
    const result = { ...defaultShortcuts }
    for (const { command, chord } of records) {
      if (!commandNames.includes(command as Command)) continue
      if (chord === "disabled") delete result[command as Command]
      else result[command as Command] = chord
    }
    return result
  }, true)
}

export function writeShortcuts(input: z.infer<typeof shortcutInput>) {
  const active = new Set<string>()
  const configured: Shortcuts = {}
  for (const key of commandNames) {
    const chord = input[key]
    if (!chord) continue
    if (active.has(chord))
      throw new ApiError(409, "Two commands cannot share a shortcut")
    active.add(chord)
    configured[key] = chord
  }
  withDatabase((db) =>
    db
      .transaction(() => {
        const clear = db.prepare(
          "DELETE FROM keyboard_shortcuts WHERE command_key=?"
        )
        const write = db.prepare("INSERT INTO keyboard_shortcuts VALUES (?,?)")
        for (const key of commandNames) clear.run(key)
        for (const key of commandNames) {
          const chord = configured[key]
          if (chord) write.run(key, chord)
          else if (defaultShortcuts[key]) write.run(key, "disabled")
        }
      })
      .immediate()
  )
  return configured
}
