import { readShortcuts } from "@/server/workbench/shortcuts"
import { connection } from "next/server"
import { WorkspaceSettings } from "@/components/live/settings"
import { ScreenHeader } from "@/components/workbench/ui"
import { preferences, workspaces } from "@/server/workbench/preferences"
import { listProfiles } from "@/server/workbench/profiles"

export const metadata = { title: "Settings | UniMQ" }

export default async function Page() {
  await connection()
  return (
    <section className="page-content">
      <ScreenHeader title="Settings" scope="Preferences and saved workspaces" />
      <WorkspaceSettings
        profiles={listProfiles()}
        initialTheme={preferences().theme}
        initialWorkspaces={workspaces()}
        initialShortcuts={readShortcuts()}
      />
    </section>
  )
}
