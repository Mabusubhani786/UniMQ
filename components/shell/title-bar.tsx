import { cn } from "@/lib/utils"
import { Radio } from "lucide-react"

export function TitleBar({ className }: { className?: string }) {
  return (
    <header
      className={cn(
        "flex h-10 shrink-0 items-center gap-2 border-b bg-card px-4 select-none",
        className
      )}
    >
      <Radio className="size-4 text-primary" />
      <span className="text-sm font-medium">UniMQ</span>
      <span className="ml-auto text-xs text-muted-foreground">MQTT Explorer</span>
    </header>
  )
}
