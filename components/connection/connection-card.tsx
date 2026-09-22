"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { StatusChip } from "@/components/patterns/status-chip"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { Play, Trash2 } from "lucide-react"

type ConnectionStatus = "connected" | "disconnected" | "connecting" | "error"

interface ConnectionProfile {
  id: string
  name: string
  host: string
  port: number
  protocol: "mqtt" | "mqtts" | "ws" | "wss"
  mqttVersion: "3.1.1" | "5.0"
  status: ConnectionStatus
  lastError?: string
  messagesPerSecond?: number
}

export function ConnectionCard({
  profile,
  onConnect,
  onDelete,
  className,
}: {
  profile: ConnectionProfile
  onConnect?: () => void
  onDelete?: () => void
  className?: string
}) {
  const isConnected = profile.status === "connected"
  const isError = profile.status === "error"
  const isConnecting = profile.status === "connecting"
  const url = `${profile.protocol}://${profile.host}:${profile.port}`

  return (
    <Card
      className={cn(
        "transition-colors",
        isError && "border-error/30",
        isConnected && "border-success/30",
        className
      )}
    >
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base">{profile.name}</CardTitle>
            <p className="font-mono text-xs text-muted-foreground">{url}</p>
          </div>
          <StatusChip status={profile.status} />
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="outline" className="text-[10px]">MQTT {profile.mqttVersion}</Badge>
          <Badge variant="outline" className="text-[10px]">{profile.protocol.toUpperCase()}</Badge>
          {isConnected && profile.messagesPerSecond !== undefined && (
            <span className="font-mono tabular-nums">{profile.messagesPerSecond.toLocaleString()} msg/s</span>
          )}
        </div>
        {isError && profile.lastError && (
          <p className="mt-2 text-xs text-error">{profile.lastError}</p>
        )}
        <div className="mt-3 flex gap-2">
          {isConnected ? (
            <Button size="sm" variant="outline" onClick={onDelete}>
              <Trash2 className="size-3.5" /> Delete
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={onConnect}
              disabled={isConnecting}
            >
              {isConnecting ? (
                <>Connecting...</>
              ) : (
                <><Play className="size-3.5" /> Connect</>
              )}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
