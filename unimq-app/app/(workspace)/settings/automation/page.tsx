import { connection } from "next/server"
import { AutomationSettings } from "@/components/live/automation"
import { ScreenHeader } from "@/components/workbench/ui"
import { embeddedStatus } from "@/server/workbench/embedded-broker"
import { listProfiles } from "@/server/workbench/profiles"
import { routingState } from "@/server/workbench/routing"
import { scheduledState } from "@/server/workbench/scheduler"

export const metadata = { title: "Automation | UniMQ" }

export default async function Page() {
  await connection()
  return (
    <section className="page-content">
      <ScreenHeader
        title="Automation"
        scope="Local broker, message routing and scheduled publishes"
      />
      <AutomationSettings
        profiles={listProfiles()}
        broker={embeddedStatus()}
        routing={routingState()}
        scheduler={scheduledState()}
      />
    </section>
  )
}
