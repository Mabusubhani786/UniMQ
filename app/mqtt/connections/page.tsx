"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ConnectionCard } from "@/components/connection/connection-card"
import { ConnectionForm } from "@/components/connection/connection-form"
import { EmptyState } from "@/components/patterns/empty-state"
import { useMqttStore } from "@/lib/mqtt-store"
import { Cable, Plus } from "lucide-react"

export default function ConnectionsPage() {
  const router = useRouter()
  const [showForm, setShowForm] = React.useState(false)
  const [filter, setFilter] = React.useState("")

  const profiles = useMqttStore((s) => s.profiles)
  const status = useMqttStore((s) => s.status)
  const activeProfileId = useMqttStore((s) => s.activeProfileId)
  const error = useMqttStore((s) => s.error)
  const messagesPerSecond = useMqttStore((s) => s.messagesPerSecond)
  const addProfile = useMqttStore((s) => s.addProfile)
  const removeProfile = useMqttStore((s) => s.removeProfile)
  const connect = useMqttStore((s) => s.connect)
  const disconnect = useMqttStore((s) => s.disconnect)

  const filtered = profiles.filter((p) =>
    p.name.toLowerCase().includes(filter.toLowerCase())
  )

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-6 py-3">
        <h1 className="text-lg font-medium">Connections</h1>
        <div className="flex items-center gap-2">
          <Input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter connections..."
            className="w-48"
          />
          <Button size="sm" onClick={() => setShowForm(true)}>
            <Plus className="size-3.5" /> New connection
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-auto p-6">
        {showForm ? (
          <div className="mx-auto max-w-2xl">
            <h2 className="mb-4 text-sm font-medium">New connection</h2>
            <ConnectionForm
              onSubmit={(data) => {
                addProfile({
                  ...data,
                  id: crypto.randomUUID(),
                })
                setShowForm(false)
              }}
              onCancel={() => setShowForm(false)}
            />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Cable}
            title={profiles.length === 0 ? "No connections yet" : "No matches"}
            description={
              profiles.length === 0
                ? "Add a broker to start exploring topics."
                : "Try a different filter."
            }
            primaryAction={
              profiles.length === 0 ? (
                <Button onClick={() => setShowForm(true)}>
                  <Plus className="size-3.5" /> New connection
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((profile) => (
              <ConnectionCard
                key={profile.id}
                profile={{
                  ...profile,
                  status: activeProfileId === profile.id ? status : "disconnected",
                  lastError: activeProfileId === profile.id ? error ?? undefined : undefined,
                  messagesPerSecond: activeProfileId === profile.id ? messagesPerSecond : undefined,
                }}
                onConnect={() => connect(profile.id)}
                onDisconnect={disconnect}
                onDelete={() => removeProfile(profile.id)}
                onOpenWorkspace={() => router.push("/mqtt/workspace")}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
