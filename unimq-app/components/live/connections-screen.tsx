import { FolderOpen } from "lucide-react"
import {
  WorkspaceConnections,
  WorkspaceControls,
} from "./profiles"
import { ScreenHeader } from "@/components/workbench/ui"
import {
  Empty as EmptyState,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import type { Profile } from "./types"

type Workspace = { id: string; name: string }

export function ConnectionsScreen({
  active,
  records,
  profiles,
  availableToAdd,
  browser = false,
}: {
  active?: Workspace | null
  records: Workspace[]
  profiles: Profile[]
  availableToAdd: Workspace[]
  browser?: boolean
}) {
  const firstWorkspace = records.length === 0
  const workspaceControls = (
    <WorkspaceControls
      active={active?.id}
      records={records}
      existing={availableToAdd}
    />
  )
  return (
    <section
      className={firstWorkspace ? "workspace-onboarding connection-theme" : "page-content connections-page connection-theme"}
    >
      <ScreenHeader
        title={active?.name ?? (firstWorkspace ? "New workspace" : "Workspaces")}
        subtitle={active ? "Saved broker connections" : firstWorkspace ? "Set up your first workspace" : undefined}
        avatar={active ? Array.from(active.name)[0]?.toLocaleUpperCase() ?? "W" : firstWorkspace ? "+" : "W"}
      >
        {active && workspaceControls}
      </ScreenHeader>
      {firstWorkspace ? workspaceControls : !active ? (
        <EmptyState className="empty-state">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderOpen aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Open a workspace</EmptyTitle>
            <EmptyDescription>
              Select a saved workspace to see its broker connections.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{workspaceControls}</EmptyContent>
        </EmptyState>
      ) : (
        <WorkspaceConnections
          key={active.id}
          workspace={active}
          profiles={profiles}
          browser={browser}
        />
      )}
    </section>
  )
}
