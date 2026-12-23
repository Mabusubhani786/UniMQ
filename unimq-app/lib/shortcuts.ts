export const commands = {
  palette: "Command palette",
  workbench: "Workbench",
  connections: "Connections",
  settings: "Settings",
} as const

export type Command = keyof typeof commands
export type Shortcuts = Partial<Record<Command, string>>
export const defaultShortcuts: Shortcuts = { palette: "Mod+K" }
