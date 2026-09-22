"use client"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { X, Copy } from "lucide-react"

interface MessageDetail {
  id: string
  topic: string
  timestamp: string
  qos: 0 | 1 | 2
  retained?: boolean
  payload: string
  payloadFormat: "text" | "json" | "hex" | "base64"
}

export function DetailDrawer({
  message,
  onClose,
  className,
}: {
  message: MessageDetail | null
  onClose?: () => void
  className?: string
}) {
  if (!message) return null

  let formattedPayload = message.payload
  try {
    formattedPayload = JSON.stringify(JSON.parse(message.payload), null, 2)
  } catch {}

  const hexPayload = Array.from(new TextEncoder().encode(message.payload))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join(" ")

  return (
    <div className={cn("flex h-full w-96 flex-col border-l", className)}>
      <div className="flex items-center justify-between border-b px-4 py-2">
        <div>
          <h3 className="font-mono text-sm truncate">{message.topic}</h3>
          <p className="text-xs text-muted-foreground">{message.timestamp}</p>
        </div>
        <div className="flex items-center gap-1">
          <Badge variant="outline" className="text-[10px]">Q{message.qos}</Badge>
          {message.retained && <Badge variant="secondary" className="text-[10px]">retained</Badge>}
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="size-4" />
          </Button>
        </div>
      </div>
      <Tabs defaultValue="text" className="flex flex-1 flex-col overflow-hidden">
        <TabsList variant="line" className="mx-4 mt-2">
          <TabsTrigger value="text">Text</TabsTrigger>
          <TabsTrigger value="json">JSON</TabsTrigger>
          <TabsTrigger value="hex">HEX</TabsTrigger>
        </TabsList>
        <TabsContent value="text" className="flex-1 overflow-auto p-4">
          <pre className="font-mono text-xs whitespace-pre-wrap break-all">{formattedPayload}</pre>
        </TabsContent>
        <TabsContent value="json" className="flex-1 overflow-auto p-4">
          <pre className="font-mono text-xs whitespace-pre-wrap break-all text-muted-foreground">
            {formattedPayload}
          </pre>
        </TabsContent>
        <TabsContent value="hex" className="flex-1 overflow-auto p-4">
          <pre className="font-mono text-[10px] whitespace-pre-wrap break-all text-muted-foreground">
            {hexPayload}
          </pre>
        </TabsContent>
      </Tabs>
      <div className="border-t p-2">
        <Button variant="outline" size="sm" className="w-full">
          <Copy className="size-3" /> Copy payload
        </Button>
      </div>
    </div>
  )
}
