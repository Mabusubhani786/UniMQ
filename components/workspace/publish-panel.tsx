"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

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
  }

  return (
    <div className={cn("flex flex-col border-t bg-card", className)}>
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="topic/to/publish"
          className="flex-1 font-mono text-xs"
        />
        <Button size="sm" onClick={handlePublish} disabled={!topic.trim()}>
          <Send className="size-3.5" /> Publish
        </Button>
      </div>
      <div className="flex items-center gap-3 px-3 py-1.5 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <Label>QoS</Label>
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
        <div className="flex items-center gap-1.5">
          <Label htmlFor="pub-retain">Retain</Label>
          <Switch id="pub-retain" size="sm" checked={retain} onCheckedChange={setRetain} />
        </div>
      </div>
      <textarea
        value={payload}
        onChange={(e) => setPayload(e.target.value)}
        placeholder="Payload"
        className="min-h-[120px] resize-none border-t bg-transparent p-3 font-mono text-xs outline-none placeholder:text-muted-foreground"
      />
    </div>
  )
}
