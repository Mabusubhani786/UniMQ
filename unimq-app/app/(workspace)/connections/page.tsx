import { connection } from "next/server"
import { BrowserConnections } from "@/components/live/browser-connections"
import { ConnectionsScreen } from "@/components/live/connections-screen"
import { isVercelDeployment } from "@/lib/deployment"
import { listProfiles, withDatabase } from "@/server/workbench/profiles"
import { connectionStatus } from "@/server/workbench/broker"
import {
  activeWorkspace,
  workspace,
  workspaces,
} from "@/server/workbench/preferences"

export const metadata = { title: "Workspace connections | UniMQ" }

export default async function Page() {
  if (isVercelDeployment()) return <BrowserConnections />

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
  return (
    <ConnectionsScreen
      active={active}
      records={records}
      profiles={profiles}
      availableToAdd={availableToAdd}
    />
  )
}
