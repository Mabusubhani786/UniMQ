import { Plus } from "lucide-react"
import Link from "next/link"
import { connection } from "next/server"
import { Button } from "@/components/ui/button"
import {
  ProfileForm,
  ProfileRowAction,
  WorkspaceControls,
} from "@/components/live/profiles"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Empty,
  GlassDialog,
  ScreenHeader,
  Status,
} from "@/components/workbench/ui"
import { brokerTransports } from "@/lib/broker-endpoint"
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
        <Empty title="Open a workspace">
          Create a workspace to save broker connections.
        </Empty>
      ) : (
        <>
          <div className="actions workspace-profile-toolbar">
            <h2>Connections</h2>
            <GlassDialog
              key={active.id}
              title="New connection"
              description={active.name}
              className="connection-dialog"
              trigger={
                <Button>
                  <Plus data-icon="inline-start" />
                  New connection
                </Button>
              }
            >
              <ProfileForm workspaceId={active.id} />
            </GlassDialog>
          </div>
          {profiles.length ? (
            <div className="table-surface">
              <Table className="data-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Host</TableHead>
                    <TableHead>Protocol</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profiles.map((profile) => {
                    const transport = brokerTransports[profile.transport]
                    return (
                      <TableRow key={profile.id}>
                        <TableCell>
                          <Link
                            className="text-link"
                            href={`/workbench/${profile.id}?open=1`}
                          >
                            {profile.name}
                          </Link>
                        </TableCell>
                        <TableCell className="mono">
                          {profile.host.includes(":")
                            ? `[${profile.host}]`
                            : profile.host}
                          :{profile.port}
                        </TableCell>
                        <TableCell>
                          {transport.websocket ? "WS" : "MQTT"}
                          {transport.secure && " + TLS"}
                        </TableCell>
                        <TableCell>
                          <Status
                            tone={
                              profile.connection.state === "connected"
                                ? "good"
                                : "neutral"
                            }
                          >
                            {profile.connection.state}
                          </Status>
                        </TableCell>
                        <TableCell className="text-right">
                          <ProfileRowAction
                            profile={profile}
                            workspaceId={active.id}
                          />
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <Empty title="No saved connections">
              Add a broker to this workspace.
            </Empty>
          )}
        </>
      )}
    </section>
  )
}
