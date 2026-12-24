import { Cable, FolderOpen } from "lucide-react"
import { connection } from "next/server"
import {
  NewProfile,
  ProfileCard,
  WorkspaceControls,
} from "@/components/live/profiles"
import { Empty, ScreenHeader } from "@/components/workbench/ui"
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
  const addConnection = active && (
    <NewProfile
      key={active.id}
      workspaceId={active.id}
      workspaceName={active.name}
    />
  )
  return (
    <section className="page-content connections-page">
      <ScreenHeader
        title={active?.name ?? "Workspaces"}
        subtitle={current ? "Saved broker connections" : undefined}
      >
        <WorkspaceControls
          active={active?.id}
          records={workspaces()}
          existing={availableToAdd}
        />
      </ScreenHeader>
      {!active || !current ? (
        <Empty title="Open a workspace" icon={FolderOpen}>
          Create a workspace to save broker connections.
        </Empty>
      ) : profiles.length ? (
        <>
          <div className="actions workspace-profile-toolbar">
            <h2>Connections</h2>
            {addConnection}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,23rem),1fr))] gap-3">
            {profiles.map((profile) => (
              <ProfileCard
                key={profile.id}
                profile={profile}
                workspaceId={active.id}
              />
            ))}
          </div>
        </>
      ) : (
        <EmptyState className="empty-state">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Cable aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>No saved connections</EmptyTitle>
            <EmptyDescription>Add a broker to this workspace.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{addConnection}</EmptyContent>
        </EmptyState>
      )}
    </section>
  )
}
