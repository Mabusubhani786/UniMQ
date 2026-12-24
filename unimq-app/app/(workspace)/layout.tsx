import type { ReactNode } from "react"
import { WorkspaceShell } from "@/components/workbench/shell"

export default function Layout({
  children,
  settingsPanel,
}: {
  children: ReactNode
  settingsPanel: ReactNode
}) {
  return (
    <WorkspaceShell>
      {children}
      {settingsPanel}
    </WorkspaceShell>
  )
}
