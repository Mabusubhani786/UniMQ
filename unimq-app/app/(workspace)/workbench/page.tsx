import { connection } from "next/server"
import { redirect } from "next/navigation"
import { activeWorkspace } from "@/server/workbench/preferences"
import { listProfiles } from "@/server/workbench/profiles"

export default async function Page() {
  await connection()
  const active = activeWorkspace()
  const profileId = active ? active.activeProfile : listProfiles()[0]?.id
  redirect(profileId ? `/workbench/${profileId}` : "/connections")
}
