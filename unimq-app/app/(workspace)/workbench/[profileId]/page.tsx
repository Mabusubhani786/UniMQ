import { isVercelDeployment } from "@/lib/deployment"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { WorkspaceLive } from "@/components/live/workspace-live"
import { workspaceLive } from "@/server/workbench/broker"
import { preferences } from "@/server/workbench/preferences"
import { profileForPage } from "../../profile-for-page"

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ profileId: string }>
  searchParams: Promise<{ connecting?: string }>
}) {
  if (isVercelDeployment()) redirect("/connections")

  await connection()
  const { profileId } = await params
  const connecting = (await searchParams).connecting === "1"
  const profile = profileForPage(profileId)
  const initial = workspaceLive(profileId)
  if (!initial.connected && !connecting) redirect("/connections")
  return (
    <WorkspaceLive
      key={profileId}
      profile={profile}
      initial={initial}
      connecting={connecting}
      initialTopicPreferences={preferences()}
    />
  )
}
