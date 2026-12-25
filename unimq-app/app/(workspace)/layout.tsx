import type { ReactNode } from "react"
import { WorkspaceShell } from "@/components/workbench/shell"
import { isVercelDeployment } from "@/lib/deployment"

export default function Layout({
  children,
  settingsPanel,
}: {
  children: ReactNode
  settingsPanel: ReactNode
}) {
  if (isVercelDeployment()) return <>{children}{settingsPanel}</>
  return (
    <WorkspaceShell>
      {children}
      {settingsPanel}
    </WorkspaceShell>
  )
}
