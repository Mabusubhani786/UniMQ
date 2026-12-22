import { ProfileConnection } from "@/components/live/profiles"
import { ScreenHeader } from "@/components/workbench/ui"
import { profileForPage } from "../../profile-for-page"

export default async function Page({
  params,
}: {
  params: Promise<{ profileId: string }>
}) {
  const profile = profileForPage((await params).profileId)
  return (
    <section className="page-content">
      <ScreenHeader
        title={profile.name}
        scope={`${profile.host}:${profile.port} · ${profile.transport.toUpperCase()} · MQTT ${profile.protocol}`}
      />
      <div className="glass-card live-panel">
        <ProfileConnection profile={profile} />
      </div>
    </section>
  )
}
