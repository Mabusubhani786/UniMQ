"use client"

import { useEffect, useRef } from "react"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  TreeExpander,
  TreeLabel,
  TreeNode,
  TreeNodeContent,
  TreeNodeTrigger,
  TreeProvider,
  TreeView,
} from "@/components/ui/tree"
import type { workspaceLive } from "@/server/workbench/broker"

type Topic = ReturnType<typeof workspaceLive>["topics"][number]
type Branch = {
  key: string
  label: string
  topic?: Topic
  children: Map<string, Branch>
  topics: number
  messages: number
  sequence: number
  receivedAt: number
}

function levels(topic: string) {
  const parts = topic.split("/")
  // shortcut: fold suffixes beyond 64 levels, use a virtualized tree for arbitrary depth.
  return parts.length <= 64
    ? parts
    : [...parts.slice(0, 63), parts.slice(63).join("/")]
}

function buildTree(host: string, topics: Topic[]) {
  const root: Branch = {
    key: "broker",
    label: host,
    children: new Map(),
    topics: topics.length,
    messages: 0,
    sequence: 0,
    receivedAt: 0,
  }
  for (const topic of [...topics].sort((a, b) =>
    a.topic.localeCompare(b.topic)
  )) {
    root.messages += topic.messages
    if (topic.sequence > root.sequence) {
      root.sequence = topic.sequence
      root.receivedAt = topic.receivedAt
    }
    let node = root
    const path: string[] = []
    for (const level of levels(topic.topic)) {
      path.push(level)
      let child = node.children.get(level)
      if (!child) {
        child = {
          key: `topic:${path.join("/")}`,
          label: level || "(empty level)",
          children: new Map(),
          topics: 0,
          messages: 0,
          sequence: 0,
          receivedAt: 0,
        }
        node.children.set(level, child)
      }
      child.topics++
      child.messages += topic.messages
      if (topic.sequence > child.sequence) {
        child.sequence = topic.sequence
        child.receivedAt = topic.receivedAt
      }
      node = child
    }
    node.topic = topic
  }
  return root
}

function TopicBranch({
  node,
  level,
  path,
  last,
  selectionPaused,
  onSelect,
}: {
  node: Branch
  level: number
  path: boolean[]
  last: boolean
  selectionPaused: boolean
  onSelect: (path: string, id?: string) => void
}) {
  const children = [...node.children.values()]
  const row = useRef<HTMLButtonElement>(null)
  const seen = useRef(0)
  const { sequence, receivedAt } = node
  useEffect(() => {
    if (sequence <= seen.current) return
    seen.current = sequence
    const element = row.current
    if (!element || Date.now() - receivedAt > 1200) return
    const color = "color-mix(in oklab, var(--primary) 28%, transparent)"
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches
    element.animate(
      [
        { backgroundColor: color },
        { backgroundColor: reduced ? color : "transparent" },
      ],
      { duration: reduced ? 800 : 650, easing: "ease-out" }
    )
  }, [sequence, receivedAt])
  return (
    <TreeNode nodeId={node.key} level={level} parentPath={path} isLast={last}>
      <TreeNodeTrigger
        ref={row}
        hasChildren={children.length > 0}
        className="mono justify-start"
        aria-label={node.topic?.topic ?? node.label}
        disabled={selectionPaused && children.length === 0}
        onClick={() => {
          if (node.key !== "broker" && !selectionPaused)
            onSelect(node.key.slice("topic:".length), node.topic?.id)
        }}
      >
        <TreeExpander hasChildren={children.length > 0} />
        <TreeLabel className="flex-none overflow-visible font-medium whitespace-nowrap">
          {node.label}
        </TreeLabel>
        {children.length > 0 && (
          <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">
            {node.topics} {node.topics === 1 ? "topic" : "topics"} ·{" "}
            {node.messages} {node.messages === 1 ? "message" : "messages"}
          </span>
        )}
      </TreeNodeTrigger>
      <TreeNodeContent hasChildren={children.length > 0}>
        {children.map((child, index) => (
          <TopicBranch
            key={child.key}
            node={child}
            level={level + 1}
            path={level === 0 ? [] : [...path, last]}
            last={index === children.length - 1}
            selectionPaused={selectionPaused}
            onSelect={onSelect}
          />
        ))}
      </TreeNodeContent>
    </TreeNode>
  )
}

export function TopicTree({
  host,
  topics,
  search,
  selectedPath,
  selectionPaused = false,
  onSelect,
}: {
  host: string
  topics: Topic[]
  search: string
  selectedPath?: string
  selectionPaused?: boolean
  onSelect: (path: string, id?: string) => void
}) {
  const root = buildTree(host, topics)
  const expanded = ["broker"]
  if (search) {
    const first = topics[0]
    const ancestors = first ? levels(first.topic) : []
    for (let index = 1; index < ancestors.length; index++) {
      expanded.push(`topic:${ancestors.slice(0, index).join("/")}`)
    }
  }
  return (
    <ScrollArea
      key={search}
      horizontal
      className="live-workbench-scroll"
      viewportProps={{ role: "region", "aria-label": "Observed topics" }}
    >
      <TreeProvider
        defaultExpandedIds={expanded}
        selectedIds={
          selectedPath === undefined ? [] : [`topic:${selectedPath}`]
        }
        indent={14}
        showIcons={false}
      >
        <TreeView className="w-max min-w-full p-0">
          <TopicBranch
            node={root}
            level={0}
            path={[]}
            last
            selectionPaused={selectionPaused}
            onSelect={onSelect}
          />
        </TreeView>
      </TreeProvider>
    </ScrollArea>
  )
}
