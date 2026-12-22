export const commands = {
  palette: "Command palette",
  workbench: "Workbench",
  connections: "Connections",
  history: "History & Search",
  exports: "Exports",
  diagnostics: "Diagnostics",
  settings: "Settings",
} as const

export type Command = keyof typeof commands
export type Shortcuts = Partial<Record<Command, string>>
export const defaultShortcuts: Shortcuts = { palette: "Mod+K" }
