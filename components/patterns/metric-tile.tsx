import { cn } from "@/lib/utils"

export function MetricTile({
  label,
  value,
  unit,
  stale,
  className,
}: {
  label: string
  value: string | number
  unit?: string
  stale?: boolean
  className?: string
}) {
  return (
    <div className={cn("flex flex-col gap-1 rounded-lg border bg-card p-3", className)}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="flex items-baseline gap-1">
        <span className={cn("font-mono text-lg font-medium tabular-nums", stale && "text-muted-foreground")}>
          {value}
        </span>
        {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
      </div>
      {stale && <span className="text-[10px] text-muted-foreground">stale</span>}
    </div>
  )
}
