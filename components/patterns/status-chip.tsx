"use client"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import {
  Wifi, WifiOff, RefreshCw, AlertTriangle, Pause, Loader2
} from "lucide-react"

type Status = "connected" | "disconnected" | "connecting" | "reconnecting" | "error" | "paused"

const statusConfig: Record<Status, { icon: React.ElementType; label: string; className: string }> = {
  connected: { icon: Wifi, label: "Connected", className: "bg-success-wash text-success-text border-success/20" },
  disconnected: { icon: WifiOff, label: "Disconnected", className: "bg-muted text-muted-foreground border-border" },
  connecting: { icon: Loader2, label: "Connecting", className: "bg-info-wash text-info-text border-info/20" },
  reconnecting: { icon: RefreshCw, label: "Reconnecting", className: "bg-warning-wash text-warning-text border-warning/20" },
  error: { icon: AlertTriangle, label: "Error", className: "bg-error-wash text-error-text border-error/20" },
  paused: { icon: Pause, label: "Paused", className: "bg-warning-wash text-warning-text border-warning/20" },
}

export function StatusChip({ status, className }: { status: Status; className?: string }) {
  const config = statusConfig[status]
  const Icon = config.icon
  return (
    <Badge variant="outline" className={cn("gap-1.5", config.className, className)}>
      <Icon className={cn("size-3", status === "connecting" && "animate-spin")} />
      {config.label}
    </Badge>
  )
}
