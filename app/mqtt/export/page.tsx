"use client"

import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/patterns/empty-state"
import { Download } from "lucide-react"

export default function ExportPage() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-6 py-3">
        <h1 className="text-lg font-medium">Export</h1>
        <Button size="sm">+ New export</Button>
      </div>
      <div className="flex-1 overflow-auto p-6">
        <EmptyState
          icon={Download}
          title="No exports configured"
          description="Stream every message to disk as it arrives."
          primaryAction={<Button>+ New export</Button>}
        />
      </div>
    </div>
  )
}
