"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { ScrollArea } from "@/components/ui/scroll-area"
import { ChevronRight, Radio, Bookmark } from "lucide-react"

interface TreeNode {
  id: string
  label: string
  count?: number
  heat?: "none" | "low" | "medium" | "high"
  bookmarked?: boolean
  children?: TreeNode[]
}

const heatColors: Record<string, string> = {
  none: "",
  low: "border-l-success",
  medium: "border-l-warning",
  high: "border-l-error",
}

function TreeNodeItem({
  node,
  depth = 0,
  selected,
  onSelect,
  expanded,
  onToggle,
}: {
  node: TreeNode
  depth?: number
  selected?: string
  onSelect?: (id: string) => void
  expanded: Set<string>
  onToggle: (id: string) => void
}) {
  const hasChildren = node.children && node.children.length > 0
  const isExpanded = expanded.has(node.id)
  const isSelected = selected === node.id

  return (
    <div>
      <button
        onClick={() => {
          onSelect?.(node.id)
          if (hasChildren) onToggle(node.id)
        }}
        className={cn(
          "flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm transition-colors border-l-2",
          heatColors[node.heat ?? "none"],
          isSelected
            ? "bg-accent-wash text-accent-foreground"
            : "hover:bg-muted text-foreground",
          !isSelected && "border-l-transparent"
        )}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
      >
        {hasChildren ? (
          <ChevronRight
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform",
              isExpanded && "rotate-90"
            )}
          />
        ) : (
          <span className="size-3.5 shrink-0" />
        )}
        <Radio className="size-3 shrink-0 text-muted-foreground" />
        <span className="flex-1 truncate font-mono text-xs">{node.label}</span>
        {node.bookmarked && <Bookmark className="size-3 shrink-0 fill-warning text-warning" />}
        {node.count !== undefined && (
          <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
            {node.count > 9999 ? "9,999+" : node.count.toLocaleString()}
          </span>
        )}
      </button>
      {hasChildren && isExpanded && (
        <div>
          {node.children!.map((child) => (
            <TreeNodeItem
              key={child.id}
              node={child}
              depth={depth + 1}
              selected={selected}
              onSelect={onSelect}
              expanded={expanded}
              onToggle={onToggle}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function VirtualTree({
  nodes,
  selected,
  onSelect,
  emptyMessage = "Subscribe to a topic filter to see traffic",
  className,
}: {
  nodes: TreeNode[]
  selected?: string
  onSelect?: (id: string) => void
  emptyMessage?: string
  className?: string
}) {
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set())

  const toggle = React.useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  if (nodes.length === 0) {
    return (
      <div className={cn("flex items-center justify-center p-8 text-sm text-muted-foreground", className)}>
        {emptyMessage}
      </div>
    )
  }

  return (
    <ScrollArea className={className}>
      <div className="py-1">
        {nodes.map((node) => (
          <TreeNodeItem
            key={node.id}
            node={node}
            selected={selected}
            onSelect={onSelect}
            expanded={expanded}
            onToggle={toggle}
          />
        ))}
      </div>
    </ScrollArea>
  )
}


