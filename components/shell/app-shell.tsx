"use client"

import { TitleBar } from "./title-bar"
import { Rail } from "./rail"
import { StatsBar } from "./stats-bar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { useMqttStore } from "@/lib/mqtt-store"

export function AppShell({ children }: { children: React.ReactNode }) {
  const status = useMqttStore((s) => s.status)
  const profiles = useMqttStore((s) => s.profiles)
  const activeProfileId = useMqttStore((s) => s.activeProfileId)
  const messagesPerSecond = useMqttStore((s) => s.messagesPerSecond)
  const topicTree = useMqttStore((s) => s.topicTree)

  const activeProfile = profiles.find((p) => p.id === activeProfileId)
  const topicCount = topicTree.size

  return (
    <TooltipProvider>
      <div className="flex h-screen flex-col overflow-hidden">
        <TitleBar />
        <div className="flex flex-1 overflow-hidden">
          <Rail />
          <main className="flex-1 overflow-hidden">{children}</main>
        </div>
        <StatsBar
          connected={status === "connected"}
          connectionName={activeProfile?.name}
          messagesPerSecond={messagesPerSecond}
          topicsCount={topicCount}
        />
      </div>
    </TooltipProvider>
  )
}
