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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import {
  MoreHorizontal,
  Play,
  Square,
  ExternalLink,
  Pencil,
  Copy,
  Trash2,
  AlertTriangle,
} from "lucide-react"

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
  uptime?: string
  reconnectCount?: number
}

export function ConnectionCard({
  profile,
  onConnect,
  onDisconnect,
  onEdit,
  onDelete,
  onDuplicate,
  onOpenWorkspace,
  className,
}: {
  profile: ConnectionProfile
  onConnect?: () => void
  onDisconnect?: () => void
  onEdit?: () => void
  onDelete?: () => void
  onDuplicate?: () => void
  onOpenWorkspace?: () => void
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
        isError && "border-error/30 ring-error/10",
        isConnected && "border-success/20",
        className
      )}
    >
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              {profile.name}
              {profile.reconnectCount && profile.reconnectCount > 3 && (
                <Badge variant="destructive" className="text-[10px]">
                  <AlertTriangle className="size-2.5" />
                  {profile.reconnectCount} reconnects
                </Badge>
              )}
            </CardTitle>
            <p className="font-mono text-xs text-muted-foreground">{url}</p>
          </div>
          <div className="flex items-center gap-1">
            <StatusChip status={profile.status} />
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                <MoreHorizontal className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={onEdit}>
                  <Pencil className="size-4" /> Edit
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onDuplicate}>
                  <Copy className="size-4" /> Duplicate
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onDelete} className="text-destructive">
                  <Trash2 className="size-4" /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="outline" className="text-[10px]">MQTT {profile.mqttVersion}</Badge>
          <Badge variant="outline" className="text-[10px]">{profile.protocol.toUpperCase()}</Badge>
          {isConnected && profile.messagesPerSecond !== undefined && (
            <span className="font-mono tabular-nums">{profile.messagesPerSecond.toLocaleString()} msg/s</span>
          )}
          {isConnected && profile.uptime && (
            <span>up {profile.uptime}</span>
          )}
        </div>
        {isError && profile.lastError && (
          <p className="mt-2 text-xs text-error-text">{profile.lastError}</p>
        )}
        <div className="mt-3 flex gap-2">
          {isConnected ? (
            <>
              <Button size="sm" variant="outline" onClick={onOpenWorkspace}>
                <ExternalLink className="size-3.5" /> Open Workspace
              </Button>
              <Button size="sm" variant="ghost" onClick={onDisconnect}>
                <Square className="size-3.5" /> Disconnect
              </Button>
            </>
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
