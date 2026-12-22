import { Session } from "@/components/live/session"
import type { Subscription, Template } from "@/components/live/types"
import { subscriptions } from "@/server/workbench/broker"
import { history, topics } from "@/server/workbench/history"
import { searches, templates } from "@/server/workbench/preferences"
import { profileForPage } from "../../profile-for-page"

export default async function Page({
  params,
}: {
  params: Promise<{ profileId: string }>
}) {
  const { profileId } = await params
  const profile = profileForPage(profileId)
  return (
    <Session
      key={profileId}
      profile={profile}
      initial={history(profileId, { limit: 50 })}
      initialTopics={topics(profileId, null, undefined)}
      initialSubscriptions={subscriptions(profileId) as Subscription[]}
      savedSearches={searches(profileId)}
      templates={templates(profileId) as Template[]}
      historyOnly
    />
  )
}
