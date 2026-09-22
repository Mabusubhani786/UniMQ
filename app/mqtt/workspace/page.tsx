"use client"

import * as React from "react"
import { Badge } from "@/components/ui/badge"
import { AlertTriangle, Check } from "lucide-react"
import { useMqttStore } from "@/lib/mqtt-store"
import { Input } from "@/components/ui/input"

export default function WorkspacePage() {
  const messages = useMqttStore((s) => s.messages)
  const totalMessages = useMqttStore((s) => s.totalMessages)
  const status = useMqttStore((s) => s.status)

  const [selectedTopic, setSelectedTopic] = React.useState<string>()
  const [topicFilter, setTopicFilter] = React.useState("")

  const topics = React.useMemo(() => {
    const uniqueTopics = new Set(messages.map((m) => m.topic))
    const topicCounts = new Map<string, number>()
    messages.forEach((m) => {
      topicCounts.set(m.topic, (topicCounts.get(m.topic) ?? 0) + 1)
    })
    return Array.from(uniqueTopics).map((topic) => ({
      id: topic,
      label: topic.split("/").pop() || topic,
      count: topicCounts.get(topic) ?? 0,
    }))
  }, [messages])

  const filteredTopics = React.useMemo(() => {
    if (!topicFilter) return topics
    return topics.filter((t) => t.id.toLowerCase().includes(topicFilter.toLowerCase()))
  }, [topics, topicFilter])

  const displayMessages = React.useMemo(() => {
    if (!selectedTopic) return messages
    return messages.filter((m) => m.topic === selectedTopic)
  }, [messages, selectedTopic])

  const selectedPayload = displayMessages.length > 0 ? displayMessages[0].payload : null

  const formatJson = (value: any, depth = 0): React.ReactNode => {
    if (value === null) return <span className="text-muted-foreground">null</span>
    if (value === undefined) return <span className="text-muted-foreground">undefined</span>
    if (typeof value === "string") return <span className="text-amber-600 dark:text-amber-400">"{value}"</span>
    if (typeof value === "number") return <span className="text-blue-600 dark:text-blue-400">{value}</span>
    if (typeof value === "boolean") return <span className="text-purple-600 dark:text-purple-400">{value.toString()}</span>
    
    if (Array.isArray(value) || (typeof value === "object" && value !== null)) {
      const keys = Object.keys(value)
      if (keys.length === 0) return <span className="text-muted-foreground">{Array.isArray(value) ? '[]' : '{}'}{}</span>
      return (
        <div>
          <div className="text-muted-foreground text-[10px]">{Array.isArray(value) ? '[' : '{'}</div>
          <div style={{ marginLeft: `${depth * 12}px` }}>
            {keys.map((key) => (
              <div key={key} className="py-0.5">
                <span className="text-emerald-600 dark:text-emerald-400 text-xs">"{key}"</span>
                <span className="text-muted-foreground mx-1">:</span>
                {formatJson(value[key], depth + 1)}
              </div>
            ))}
          </div>
          <div className="text-muted-foreground text-[10px]">{Array.isArray(value) ? ']' : '}'}</div>
        </div>
      )
    }
    return <span className="text-xs">{String(value)}</span>
  }

  const selectedTopicMessages = displayMessages

  return (
    <div className="flex h-full flex-col min-h-0">
      <div className="flex items-center justify-between border-b px-4 py-2 shrink-0">
        <div className="flex items-center gap-3">
          {status === "connected" ? (
            <Badge className="bg-success/10 text-success border-success/20">
              <Check className="size-3" /> Connected
            </Badge>
          ) : status === "connecting" ? (
            <Badge className="bg-warning/10 text-warning border-warning/20">Connecting...</Badge>
          ) : (
            <Badge variant="outline" className="border-error/20 text-error">
              <AlertTriangle className="size-3" /> Disconnected
            </Badge>
          )}
          <Input
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            placeholder="Filter topics..."
            className="w-48"
          />
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="font-mono">{totalMessages.toLocaleString()} messages</Badge>
          <Badge variant="outline">{topics.length} topics</Badge>
        </div>
      </div>
      <div className="flex flex-1 min-h-0">
        <div className="w-64 border-r bg-muted/30">
          <div className="p-2 border-b">
            <span className="text-xs font-medium text-muted-foreground">TOPICS ({filteredTopics.length})</span>
          </div>
          <div className="h-[calc(100vh-140px)] overflow-y-auto">
            {filteredTopics.map((node) => (
              <button
                key={node.id}
                onClick={() => setSelectedTopic(node.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted/70 border-l-2 transition-colors ${selectedTopic === node.id ? "bg-accent text-accent-foreground border-l-accent" : "border-l-transparent"}`}
              >
                <span className="font-mono text-xs truncate flex-1">{node.label}</span>
                {node.count > 0 && (
                  <Badge variant="secondary" className="text-[10px] shrink-0">{node.count}</Badge>
                )}
              </button>
            ))}
          </div>
        </div>
        <div className="w-80 border-l overflow-y-auto bg-muted/10">
          <div className="p-2 border-b">
            <span className="text-xs font-medium text-muted-foreground">JSON PAYLOAD</span>
          </div>
          {!selectedPayload ? (
            <div className="p-8 text-center">
              <p className="text-sm text-muted-foreground">Select a topic to view messages</p>
            </div>
          ) : (
            <div className="p-3 text-sm">
              {(() => {
                try {
                  const parsed = JSON.parse(selectedPayload)
                  return formatJson(parsed)
                } catch {
                  return <span className="text-muted-foreground text-xs">{selectedPayload}</span>
                }
              })()}
            </div>
          )}
          {selectedTopicMessages.length > 1 && (
            <div className="border-t p-3">
              <div className="text-xs font-medium text-muted-foreground mb-2">ALL MESSAGES ({selectedTopicMessages.length})</div>
              <div className="space-y-1">
                {selectedTopicMessages.slice(1).map((msg) => (
                  <div key={msg.id} className="text-xs font-mono text-muted-foreground truncate">
                    {msg.topic} - {msg.payload.slice(0, 40)}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
