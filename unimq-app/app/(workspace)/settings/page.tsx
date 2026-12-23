import { readShortcuts } from "@/server/workbench/shortcuts"
import { connection } from "next/server"
import { WorkspaceSettings } from "@/components/live/settings"
import { ScreenHeader } from "@/components/workbench/ui"
import {
  activeWorkspace,
  preferences,
  workspaces,
} from "@/server/workbench/preferences"
import { listProfiles } from "@/server/workbench/profiles"
import Link from "next/link"
import { Button } from "@/components/ui/button"

export const metadata = { title: "Settings | UniMQ" }

export default async function Page() {
  await connection()
  return (
    <section className="page-content settings-page">
      <ScreenHeader
        title="Settings"
        scope="Workspace and local storage"
        subtitle="Manage local workspace profiles, broker associations, and storage on this machine."
      >
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href="/settings/automation" />}
        >
          Automation
        </Button>
      </ScreenHeader>
      <WorkspaceSettings
        activeWorkspaceId={activeWorkspace()?.id}
        profiles={listProfiles()}
        initialTheme={preferences().theme}
        initialWorkspaces={workspaces()}
        initialShortcuts={readShortcuts()}
      />
    </section>
  )
}
