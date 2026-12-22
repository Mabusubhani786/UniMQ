import type { ReactNode } from "react"
import { WorkspaceShell } from "@/components/workbench/shell"

export default function Layout({ children }: { children: ReactNode }) {
  return <WorkspaceShell>{children}</WorkspaceShell>
}
