"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { Send } from "lucide-react"

export function PublishPanel({
  onPublish,
  className,
}: {
  onPublish?: (topic: string, payload: string, qos: 0 | 1 | 2, retain: boolean) => void
  className?: string
}) {
  const [topic, setTopic] = React.useState("")
  const [payload, setPayload] = React.useState("")
  const [qos, setQos] = React.useState<0 | 1 | 2>(0)
  const [retain, setRetain] = React.useState(false)

  const handlePublish = () => {
    if (!topic.trim()) return
    onPublish?.(topic, payload, qos, retain)
    setPayload("")
  }

  return (
    <div className={cn("flex flex-col border-t", className)}>
      <div className="flex items-center gap-2 border-b px-4 py-2">
        <Input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="topic/to/publish"
          className="flex-1 font-mono text-xs"
        />
        <Button size="sm" onClick={handlePublish} disabled={!topic.trim()}>
          <Send className="size-3" /> Publish
        </Button>
      </div>
      <div className="flex items-center justify-between px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">QoS:</span>
          <div className="flex gap-0.5 rounded-md border bg-muted p-0.5">
            {([0, 1, 2] as const).map((q) => (
              <button
                key={q}
                onClick={() => setQos(q)}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                  qos === q ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                )}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Retain</span>
          <Switch checked={retain} onCheckedChange={setRetain} />
        </div>
      </div>
      <textarea
        value={payload}
        onChange={(e) => setPayload(e.target.value)}
        placeholder="Payload"
        className="min-h-[80px] resize-none border-t bg-transparent p-3 font-mono text-xs outline-none placeholder:text-muted-foreground"
      />
    </div>
  )
}
