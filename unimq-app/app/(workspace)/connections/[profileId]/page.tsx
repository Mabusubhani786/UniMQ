import Link from "next/link"
import { brokerTransports } from "@/lib/broker-endpoint"
import { ProfileConnection } from "@/components/live/profiles"
import { Button } from "@/components/ui/button"
import { ScreenHeader } from "@/components/workbench/ui"
import { withDatabase } from "@/server/workbench/profiles"
import { activeWorkspace } from "@/server/workbench/preferences"
import { profileForPage } from "../../profile-for-page"

export default async function Page({
  params,
}: {
  params: Promise<{ profileId: string }>
}) {
  const profile = profileForPage((await params).profileId)
  const active = activeWorkspace()
  const workspaceId = withDatabase(
    (db) =>
      db
        .prepare<[string, string], { id: string }>(
          `SELECT workspace_id AS id FROM workspace_profiles WHERE profile_id = ?
       ORDER BY workspace_id = ? DESC, workspace_id LIMIT 1`
        )
        .get(profile.id, active?.id ?? "")?.id,
    true
  )
  const transport = brokerTransports[profile.transport]
  const host = profile.host.includes(":") ? `[${profile.host}]` : profile.host

  return (
    <section className="page-content connection-detail">
      <ScreenHeader
        title={profile.name}
        subtitle={`${host}:${profile.port} · ${transport.websocket ? "WS" : "MQTT"}${transport.secure ? " + TLS" : ""}`}
      >
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href="/connections" />}
        >
          Connections
        </Button>
      </ScreenHeader>
      <ProfileConnection profile={profile} workspaceId={workspaceId} />
    </section>
  )
}
