import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Wifi, WifiOff } from "lucide-react"

export function StatsBar({
  connected,
  connectionName,
  messagesPerSecond,
  topicsCount,
  className,
}: {
  connected: boolean
  connectionName?: string
  messagesPerSecond?: number
  topicsCount?: number
  className?: string
}) {
  return (
    <footer
      className={cn(
        "flex h-7 shrink-0 items-center gap-3 border-t bg-card px-4 text-xs text-muted-foreground select-none",
        className
      )}
    >
      <div className="flex items-center gap-1.5">
        {connected ? (
          <Wifi className="size-3 text-success" />
        ) : (
          <WifiOff className="size-3 text-muted-foreground" />
        )}
        <span className={cn(!connected && "text-muted-foreground")}>
          {connectionName ?? "No connection"}
        </span>
      </div>
      <Separator orientation="vertical" className="h-3" />
      {connected && messagesPerSecond !== undefined && (
        <span className="font-mono tabular-nums">{messagesPerSecond.toLocaleString()} msg/s</span>
      )}
      {connected && topicsCount !== undefined && (
        <span className="font-mono tabular-nums">{topicsCount.toLocaleString()} topics</span>
      )}
      <div className="ml-auto">
        <Badge variant="outline" className="text-[10px]">v0.1.0</Badge>
      </div>
    </footer>
  )
}
