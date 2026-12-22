import { connection } from "next/server"
import { ExportForm } from "@/components/live/exports"
import { CaptureRecovery } from "@/components/live/capture-recovery"
import { Empty, ScreenHeader } from "@/components/workbench/ui"
import { listProfiles } from "@/server/workbench/profiles"

export const metadata = { title: "Exports | UniMQ" }

export default async function Page() {
  await connection()
  const profiles = listProfiles()
  return (
    <section className="page-content">
      <ScreenHeader title="Exports" scope="Download broker messages" />
      {profiles.length ? (
        <ExportForm profiles={profiles} />
      ) : (
        <Empty title="No broker profiles">
          Add a profile before exporting messages.
        </Empty>
      )}
      <CaptureRecovery />
    </section>
  )
}
