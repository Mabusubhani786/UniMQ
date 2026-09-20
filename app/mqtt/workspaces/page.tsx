"use client"

import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/patterns/empty-state"
import { FolderOpen } from "lucide-react"

export default function WorkspacesPage() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-6 py-3">
        <h1 className="text-lg font-medium">Saved Workspaces</h1>
      </div>
      <div className="flex-1 overflow-auto p-6">
        <EmptyState
          icon={FolderOpen}
          title="No saved workspaces"
          description="Save your current setup to return to it later."
        />
      </div>
    </div>
  )
}
