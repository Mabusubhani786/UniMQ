"use client"

import * as React from "react"
import { VirtualTree } from "@/components/workspace/virtual-tree"
import { mapToTree } from "@/lib/mqtt-store"
import { MessageTable } from "@/components/workspace/message-table"
import { DetailDrawer } from "@/components/workspace/detail-drawer"
import { PublishPanel } from "@/components/workspace/publish-panel"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { useMqttStore } from "@/lib/mqtt-store"
import { Pause, Play, Trash2 } from "lucide-react"

export default function WorkspacePage() {
  const messages = useMqttStore((s) => s.messages)
  const topicTree = useMqttStore((s) => s.topicTree)
  const totalMessages = useMqttStore((s) => s.totalMessages)
  const status = useMqttStore((s) => s.status)
  const publish = useMqttStore((s) => s.publish)
  const clearMessages = useMqttStore((s) => s.clearMessages)

  const [selectedTopic, setSelectedTopic] = React.useState<string>()
  const [selectedMessageId, setSelectedMessageId] = React.useState<string>()
  const [paused, setPaused] = React.useState(false)
  const [topicFilter, setTopicFilter] = React.useState("")

  const treeNodes = React.useMemo(() => {
    const nodes = mapToTree(topicTree)
    if (!topicFilter) return nodes
    const filterLower = topicFilter.toLowerCase()
    const filterNode = (node: any): any | null => {
      if (node.id.toLowerCase().includes(filterLower)) return node
      const filteredChildren = (node.children ?? [])
        .map(filterNode)
        .filter(Boolean)
      if (filteredChildren.length > 0) return { ...node, children: filteredChildren }
      return null
    }
    return nodes.map(filterNode).filter(Boolean)
  }, [topicTree, topicFilter])

  const displayMessages = React.useMemo(() => {
    if (!topicFilter) return messages
    return messages.filter((m) =>
      m.topic.toLowerCase().includes(topicFilter.toLowerCase())
    )
  }, [messages, topicFilter])

  const selectedMessage = selectedMessageId
    ? messages.find((m) => m.id === selectedMessageId)
    : null

  const topicCount = topicTree.size

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b px-4 py-2">
        {status !== "connected" && (
          <Badge variant="outline" className="text-muted-foreground">
            Not connected
          </Badge>
        )}
        <Input
          value={topicFilter}
          onChange={(e) => setTopicFilter(e.target.value)}
          placeholder="Filter topics..."
          className="w-48"
        />
        <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="outline">{totalMessages.toLocaleString()} messages</Badge>
          <Badge variant="outline">{topicCount} topics</Badge>
          {status === "connected" && (
            <Button variant="ghost" size="icon-sm" onClick={clearMessages}>
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-1 overflow-hidden">
        {/* Tree Panel */}
        <div className="w-72 shrink-0 overflow-hidden border-r">
          <VirtualTree
            nodes={treeNodes}
            selected={selectedTopic}
            onSelect={setSelectedTopic}
            emptyMessage={status === "connected" ? "Subscribe to a topic to see traffic" : "Connect to a broker first"}
          />
        </div>
        {/* Message Stream */}
        <div className="flex flex-1 flex-col overflow-hidden">
          <MessageTable
            messages={displayMessages}
            selected={selectedMessageId}
            onSelect={setSelectedMessageId}
          />
          <PublishPanel onPublish={publish} />
        </div>
        {/* Detail Drawer */}
        {selectedMessage && (
          <DetailDrawer
            message={{
              ...selectedMessage,
              payloadFormat: "json",
            }}
            onClose={() => setSelectedMessageId(undefined)}
          />
        )}
      </div>
    </div>
  )
}
