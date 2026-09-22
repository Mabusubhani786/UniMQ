"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { AlertTriangle } from "lucide-react"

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

  // Track new messages for shine effect
  const [newMessageIds, setNewMessageIds] = React.useState<Set<string>>(new Set())
  
  React.useEffect(() => {
    const lastMsg = messages[messages.length - 1]
    if (lastMsg && messages.length > 0) {
      setNewMessageIds(new Set([lastMsg.id]))
      const timer = setTimeout(() => setNewMessageIds(new Set()), 1500)
      return () => clearTimeout(timer)
    }
  }, [messages])

  React.useEffect(() => {
    if (autoScroll && endRef.current) {
      endRef.current.scrollIntoView({ behavior: "smooth" })
    }
  }, [messages.length, autoScroll])

  const handleScroll = () => {
    if (!containerRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current
    setAutoScroll(scrollHeight - scrollTop - clientHeight < 100)
  }

  if (messages.length === 0) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-2 p-8 text-center", className)}>
        <div className="rounded-full bg-muted p-4">
          <AlertTriangle className="size-6 text-muted-foreground" />
        </div>
        <div>
          <p className="text-sm font-medium">No messages yet</p>
          <p className="text-xs text-muted-foreground">Subscribe to a topic to see incoming messages</p>
        </div>
      </div>
    )
  }

  return (
    <div className={cn("flex flex-col h-full", className)}>
      <div className="flex items-center border-b bg-muted/50 px-4 py-2 text-xs font-medium text-muted-foreground">
        <span className="w-24 shrink-0">Time</span>
        <span className="flex-1 min-w-0">Topic</span>
        <span className="w-32 shrink-0">Payload</span>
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
          if (preview.length > 60) preview = preview.slice(0, 60) + "..."
          const isNew = newMessageIds.has(msg.id)

          return (
            <div
              key={msg.id}
              className={cn(
                "relative flex w-full items-center border-b px-4 py-2 text-left text-xs transition-colors hover:bg-muted/50",
                selected === msg.id && "bg-accent-wash border-l-2 border-l-accent",
                isNew && "bg-gradient-to-r from-emerald-500/20 to-transparent"
              )}
            >
              {isNew && (
                <span className="absolute left-0 top-0 h-full w-1 bg-emerald-500 animate-pulse" />
              )}
              <span className="w-24 shrink-0 font-mono text-muted-foreground">{msg.timestamp}</span>
              <span className="flex-1 truncate font-mono">{msg.topic}</span>
              <span className="w-32 shrink-0 truncate font-mono text-muted-foreground">{preview}</span>
              <span className="w-16 shrink-0 text-right font-mono text-muted-foreground">{formatSize(msg.size)}</span>
              <span className="w-10 shrink-0 text-center">
                <Badge variant="outline" className="text-[9px] px-1">Q{msg.qos}</Badge>
              </span>
            </div>
          )
        })}
        <div ref={endRef} />
      </div>
    </div>
  )
}
