import { FolderOpen } from "lucide-react"
import { connection } from "next/server"
import {
  WorkspaceConnections,
  WorkspaceControls,
} from "@/components/live/profiles"
import { ScreenHeader } from "@/components/workbench/ui"
import {
  Empty as EmptyState,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { listProfiles, withDatabase } from "@/server/workbench/profiles"
import { connectionStatus } from "@/server/workbench/broker"
import {
  activeWorkspace,
  workspace,
  workspaces,
} from "@/server/workbench/preferences"

export const metadata = { title: "Workspace connections | UniMQ" }

export default async function Page() {
  await connection()
  const active = activeWorkspace()
  const records = workspaces()
  const current = active ? workspace(active.id) : undefined
  const available = listProfiles()
  const assigned = withDatabase(
    (db) =>
      db
        .prepare("SELECT DISTINCT profile_id AS id FROM workspace_profiles")
        .all() as { id: string }[],
    true
  )
  const availableToAdd = available.filter(
    ({ id }) => !assigned.some((record) => record.id === id)
  )
  const profiles = available
    .filter(({ id }) => current?.profiles.includes(id))
    .map((profile) => ({
      ...profile,
      connection: connectionStatus(profile.id),
    }))
  const workspaceControls = (
    <WorkspaceControls
      active={active?.id}
      records={records}
      existing={availableToAdd}
    />
  )
  return (
    <section className="page-content connections-page">
      <ScreenHeader
        title={active?.name ?? "Workspaces"}
        subtitle={current ? "Saved broker connections" : undefined}
      >
        {active && workspaceControls}
      </ScreenHeader>
      {!active || !current ? (
        <EmptyState className="empty-state">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderOpen aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>
              {records.length === 0
                ? "Create your first workspace"
                : "Open a workspace"}
            </EmptyTitle>
            <EmptyDescription>
              {records.length === 0
                ? "Name your workspace to start saving broker connections."
                : "Select a saved workspace to see its broker connections."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{workspaceControls}</EmptyContent>
        </EmptyState>
      ) : (
        <WorkspaceConnections
          key={active.id}
          workspace={active}
          profiles={profiles}
        />
      )}
    </section>
  )
}
