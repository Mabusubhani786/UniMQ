import { WorkspaceLive } from "@/components/live/workspace-live"
import { workspaceLive } from "@/server/workbench/broker"
import { templates } from "@/server/workbench/preferences"
import { profileForPage } from "../../profile-for-page"

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ profileId: string }>
  searchParams: Promise<{ open?: string | string[] }>
}) {
  const { profileId } = await params
  const profile = profileForPage(profileId)
  return (
    <WorkspaceLive
      key={profileId}
      profile={profile}
      initial={workspaceLive(profileId)}
      savedTemplates={templates(profileId)}
      openConnection={(await searchParams).open === "1"}
    />
  )
}
