"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { Search, Download, Trash2 } from "lucide-react"

const mockLogs = [
  { id: "1", time: "12:00:04.123", level: "info", source: "mqtt", message: "Connected to mqtts://mq.acme.io:8883" },
  { id: "2", time: "12:00:04.456", level: "info", source: "mqtt", message: "Subscribed to factory/#" },
  { id: "3", time: "12:00:05.789", level: "debug", source: "app", message: "Message buffer flushed (124 messages)" },
  { id: "4", time: "12:01:12.012", level: "warn", source: "export", message: "Disk usage above 80% on /dev/sda1" },
  { id: "5", time: "12:02:34.345", level: "error", source: "mqtt", message: "Connection lost: timeout after 30s" },
]

const levelColors: Record<string, string> = {
  debug: "text-muted-foreground",
  info: "text-info",
  warn: "text-warning",
  error: "text-error",
}

export default function LogsPage() {
  const [filter, setFilter] = React.useState("")
  const filtered = mockLogs.filter(
    (l) =>
      l.message.toLowerCase().includes(filter.toLowerCase()) ||
      l.level.includes(filter.toLowerCase()) ||
      l.source.includes(filter.toLowerCase())
  )

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-6 py-3">
        <h1 className="text-lg font-medium">Logs</h1>
        <div className="flex items-center gap-2">
          <Input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter logs..."
            className="w-48"
          />
          <Button variant="outline" size="sm"><Download className="size-3.5" /> Export</Button>
          <Button variant="ghost" size="sm"><Trash2 className="size-3.5" /> Clear</Button>
        </div>
      </div>
      <ScrollArea className="flex-1">
        <div className="divide-y">
          {filtered.map((log) => (
            <div key={log.id} className="flex items-start gap-3 px-6 py-2 font-mono text-xs">
              <span className="shrink-0 text-muted-foreground tabular-nums">{log.time}</span>
              <Badge variant="outline" className={cn("shrink-0 text-[10px]", levelColors[log.level])}>
                {log.level}
              </Badge>
              <span className="shrink-0 text-muted-foreground">{log.source}</span>
              <span className="flex-1">{log.message}</span>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}
