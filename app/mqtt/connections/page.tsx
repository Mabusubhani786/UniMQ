"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { useMqttStore } from "@/lib/mqtt-store"
import { Plus, Trash2, Play, Wifi, Activity, AlertTriangle } from "lucide-react"

export default function ConnectionsPage() {
  const router = useRouter()
  const [showForm, setShowForm] = React.useState(false)
  const [filter, setFilter] = React.useState("")
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const profiles = useMqttStore((s) => s.profiles)
  const status = useMqttStore((s) => s.status)
  const activeProfileId = useMqttStore((s) => s.activeProfileId)
  const error = useMqttStore((s) => s.error)
  const messagesPerSecond = useMqttStore((s) => s.messagesPerSecond)
  const addProfile = useMqttStore((s) => s.addProfile)
  const removeProfile = useMqttStore((s) => s.removeProfile)
  const connect = useMqttStore((s) => s.connect)

  const filtered = profiles.filter((p) =>
    p.name.toLowerCase().includes(filter.toLowerCase())
  )

  const getStatusColor = (status: string) => {
    switch (status) {
      case "connected": return "bg-success/10 text-success border-success/20"
      case "connecting": return "bg-warning/10 text-warning border-warning/20"
      case "error": return "bg-error/10 text-error border-error/20"
      default: return "bg-muted text-muted-foreground border-border"
    }
  }

  const handleConnect = async (profileId: string) => {
    setIsSubmitting(true)
    try {
      await connect(profileId)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-6 py-4">
        <div>
          <h1 className="text-lg font-medium">Connections</h1>
          <p className="text-sm text-muted-foreground">Manage your MQTT broker connections</p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter connections..."
            className="w-56"
          />
          <Button size="sm" onClick={() => setShowForm(true)}>
            <Plus className="size-3.5" /> New connection
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-auto p-6">
        {showForm ? (
          <div className="mx-auto max-w-lg">
            <div className="rounded-lg border bg-card p-6">
              <h2 className="text-base font-medium mb-1">New connection</h2>
              <p className="text-sm text-muted-foreground mb-4">Enter your broker details</p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  const formData = new FormData(e.currentTarget)
                  const clientId = `unimq-${Math.random().toString(16).slice(2, 8)}`
                  addProfile({
                    id: crypto.randomUUID(),
                    name: formData.get("name") as string,
                    host: formData.get("host") as string,
                    port: Number(formData.get("port")),
                    protocol: formData.get("protocol") as "mqtt" | "mqtts" | "ws" | "wss",
                    mqttVersion: "3.1.1",
                    username: formData.get("username") as string,
                    password: formData.get("password") as string,
                    clientId,
                    keepAlive: 60,
                    cleanSession: true,
                    autoReconnect: true,
                    reconnectInterval: 30,
                  })
                  setShowForm(false)
                  await handleConnect(profiles[profiles.length - 1]?.id || crypto.randomUUID())
                }}
                className="space-y-4"
              >
                <div>
                  <label className="text-sm font-medium">Name</label>
                  <Input name="name" placeholder="Production broker" required className="mt-1" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium">Host</label>
                    <Input name="host" placeholder="broker.example.com" required className="mt-1" />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Port</label>
                    <Input name="port" type="number" defaultValue={1883} required className="mt-1" />
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium">Protocol</label>
                  <select
                    name="protocol"
                    defaultValue="mqtt"
                    className="w-full mt-1 rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <option value="mqtt">MQTT (TCP)</option>
                    <option value="mqtts">MQTT + TLS</option>
                    <option value="ws">WebSocket</option>
                    <option value="wss">WebSocket + TLS</option>
                  </select>
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium">Username</label>
                    <Input name="username" placeholder="optional" className="mt-1" />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Password</label>
                    <Input name="password" type="password" placeholder="optional" className="mt-1" />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="ghost" onClick={() => setShowForm(false)} disabled={isSubmitting}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? <Activity className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
                    {isSubmitting ? "Connecting..." : "Save & Connect"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
            <div className="space-y-1">
              <h3 className="text-sm font-medium">{profiles.length === 0 ? "No connections yet" : "No matches"}</h3>
              <p className="text-sm text-muted-foreground">
                {profiles.length === 0 ? "Add a broker to start exploring topics." : "Try a different filter."}
              </p>
            </div>
            {profiles.length === 0 && (
              <Button onClick={() => setShowForm(true)}>
                <Plus className="size-3.5" /> New connection
              </Button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((profile) => {
              const isActive = activeProfileId === profile.id
              const activeStatus = isActive ? status : "disconnected"
              return (
                <div key={profile.id} className="rounded-lg border bg-card p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h3 className="font-medium">{profile.name}</h3>
                      <p className="font-mono text-xs text-muted-foreground">
                        {profile.protocol}://{profile.host}:{profile.port}
                      </p>
                    </div>
                    <Badge className={getStatusColor(activeStatus)}>
                      {activeStatus === "connected" && <Wifi className="size-3" />}
                      {activeStatus === "connecting" && <Activity className="size-3 animate-spin" />}
                      {activeStatus === "error" && <AlertTriangle className="size-3" />}
                      {activeStatus === "disconnected" && "Disconnected"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                    <Badge variant="outline">{profile.protocol.toUpperCase()}</Badge>
                    <Badge variant="outline">MQTT {profile.mqttVersion}</Badge>
                    {isActive && activeStatus === "connected" && messagesPerSecond !== undefined && (
                      <span className="font-mono">{messagesPerSecond} msg/s</span>
                    )}
                  </div>
                  {isActive && activeStatus === "error" && error && (
                    <p className="text-xs text-error mb-3">{error}</p>
                  )}
                  <div className="flex gap-2">
                    {isActive && activeStatus === "connected" ? (
                      <Button size="sm" variant="destructive" onClick={() => removeProfile(profile.id)}>
                        <Trash2 className="size-3.5" /> Delete
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={() => handleConnect(profile.id)}
                        disabled={activeStatus === "connecting"}
                      >
                        <Play className="size-3.5" />
                        {activeStatus === "connecting" ? "Connecting..." : "Connect"}
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
