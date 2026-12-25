import { BrowserSettings } from "@/components/live/browser-settings"
import { isVercelDeployment } from "@/lib/deployment"
import { readShortcuts } from "@/server/workbench/shortcuts"
import { connection } from "next/server"
import { WorkspaceSettings } from "@/components/live/settings"
import { SettingsSheet } from "@/components/live/settings-sheet"
import {
  activeWorkspace,
  preferences,
  workspaces,
} from "@/server/workbench/preferences"
import { listProfiles } from "@/server/workbench/profiles"

export async function SettingsContent({
  intercepted = false,
}: {
  intercepted?: boolean
}) {
  if (isVercelDeployment()) return <BrowserSettings intercepted={intercepted} />

  await connection()
  const savedPreferences = preferences()
  return (
    <SettingsSheet intercepted={intercepted}>
      <WorkspaceSettings
        activeWorkspaceId={activeWorkspace()?.id}
        profiles={listProfiles()}
        initialTheme={savedPreferences.theme}
        initialTopicPreferences={savedPreferences}
        initialWorkspaces={workspaces()}
        initialShortcuts={readShortcuts()}
      />
    </SettingsSheet>
  )
}
