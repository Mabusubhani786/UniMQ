"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"

interface Message {
  id: string
  timestamp: string
  topic: string
  payload: string
  qos: 0 | 1 | 2
  retained?: boolean
  size: number
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

export function MessageTable({
  messages,
  selected,
  onSelect,
  className,
}: {
  messages: Message[]
  selected?: string
  onSelect?: (id: string) => void
  className?: string
}) {
  const endRef = React.useRef<HTMLDivElement>(null)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const [autoScroll, setAutoScroll] = React.useState(true)

  React.useEffect(() => {
    if (autoScroll && endRef.current) {
      endRef.current.scrollIntoView({ behavior: "instant" })
    }
  }, [messages.length, autoScroll])

  const handleScroll = () => {
    if (!containerRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current
    setAutoScroll(scrollHeight - scrollTop - clientHeight < 50)
  }

  if (messages.length === 0) {
    return (
      <div className={cn("flex items-center justify-center p-8 text-sm text-muted-foreground", className)}>
        No messages yet. Subscribe to see traffic.
      </div>
    )
  }

  return (
    <div className={cn("flex flex-col", className)}>
      <div className="flex items-center border-b px-3 py-1.5 text-xs font-medium text-muted-foreground">
        <span className="w-24 shrink-0">Time</span>
        <span className="flex-1">Topic</span>
        <span className="w-16 shrink-0 truncate">Payload</span>
        <span className="w-16 shrink-0 text-right">Size</span>
        <span className="w-10 shrink-0 text-center">QoS</span>
      </div>
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-auto"
      >
        {messages.map((msg) => {
          let preview = msg.payload
          if (preview.length > 80) preview = preview.slice(0, 80) + "…"

          return (
            <button
              key={msg.id}
              onClick={() => onSelect?.(msg.id)}
              className={cn(
                "flex w-full items-center border-b px-3 py-1.5 text-left text-xs transition-colors",
                selected === msg.id
                  ? "bg-accent-wash border-l-2 border-l-accent"
                  : "hover:bg-muted border-l-2 border-l-transparent"
              )}
            >
              <span className="w-24 shrink-0 font-mono text-muted-foreground tabular-nums">
                {msg.timestamp}
              </span>
              <span className="flex-1 truncate font-mono">{msg.topic}</span>
              <span className="w-16 shrink-0 truncate font-mono text-muted-foreground text-[11px]">
                {preview}
              </span>
              <span className="w-16 shrink-0 text-right font-mono text-muted-foreground tabular-nums">
                {formatSize(msg.size)}
              </span>
              <span className="w-10 shrink-0 text-center">
                <Badge variant="outline" className="text-[10px]">Q{msg.qos}</Badge>
              </span>
            </button>
          )
        })}
        <div ref={endRef} />
      </div>
    </div>
  )
}
