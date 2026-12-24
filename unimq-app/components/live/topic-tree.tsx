"use client"

import { useEffect, useMemo, useRef } from "react"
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
import {
  defaultTopicPreferences,
  type TopicPreferences,
} from "@/lib/topic-preferences"

type Topic = ReturnType<typeof workspaceLive>["topics"][number]
type Branch = {
  key: string
  label: string
  topic?: Topic
  activity?: Topic
  children: Map<string, Branch>
  topics: number
  messages: number
}
const topicCollator = new Intl.Collator(undefined, { numeric: true })

function orderedChildren(node: Branch, order: TopicPreferences["topicOrder"]) {
  const children = [...node.children.values()]
  if (order === "default") return children
  return children.sort((a, b) => {
    const count =
      order === "messages"
        ? b.messages - a.messages
        : order === "topics"
          ? b.topics - a.topics
          : 0
    return (
      count ||
      topicCollator.compare(a.label, b.label) ||
      a.key.localeCompare(b.key)
    )
  })
}

function autoExpandBranches(
  node: Branch,
  limit: TopicPreferences["autoExpand"],
  expanded: string[]
) {
  for (const child of node.children.values()) {
    if (!child.children.size) continue
    if (limit === "all" || child.topics <= limit) expanded.push(child.key)
    autoExpandBranches(child, limit, expanded)
  }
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
  }
  for (const topic of [...topics].sort((a, b) =>
    a.topic.localeCompare(b.topic)
  )) {
    root.messages += topic.messages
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
        }
        node.children.set(level, child)
      }
      child.topics++
      child.messages += topic.messages
      if (!child.activity || topic.sequence > child.activity.sequence) {
        child.activity = topic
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
  order,
  onSelect,
}: {
  node: Branch
  level: number
  path: boolean[]
  last: boolean
  selectionPaused: boolean
  order: TopicPreferences["topicOrder"]
  onSelect: (path: string, id?: string) => void
}) {
  const children = orderedChildren(node, order)
  const activity = useRef<HTMLSpanElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  const messageEnd = useRef<HTMLSpanElement>(null)
  const { id, sequence, receivedAt } = node.activity ?? {}
  const summary = node.topic?.summary
  useEffect(() => {
    const element = activity.current
    const name = label.current
    if (
      !element ||
      !name ||
      !sequence ||
      receivedAt === undefined ||
      Date.now() - receivedAt > 1200
    )
      return
    const start = name.getBoundingClientRect()
    const end = messageEnd.current?.getBoundingClientRect()
    const contentWidth =
      Math.max(start.right, end?.right ?? start.right) - start.left
    const width = `calc(${contentWidth}px + 0.5rem)`
    const color = "color-mix(in oklab, var(--primary) 24%, transparent)"
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches
    const flash = element.animate(
      [
        { width, backgroundColor: color },
        { width, backgroundColor: reduced ? color : "transparent" },
      ],
      { duration: reduced ? 800 : 650, easing: "ease-out" }
    )
    return () => flash.cancel()
  }, [id, sequence, receivedAt])
  return (
    <TreeNode nodeId={node.key} level={level} parentPath={path} isLast={last}>
      <TreeNodeTrigger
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
        <span className="relative isolate flex min-w-0 flex-1 items-baseline gap-1 px-1">
          <span
            ref={activity}
            data-topic-activity=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-0 max-w-full rounded-[5px]"
          />
          <span ref={label} className="inline-flex shrink-0">
            <TreeLabel className="flex-none overflow-visible font-medium whitespace-nowrap">
              {node.label}
            </TreeLabel>
          </span>
          {summary && (
            <span className="min-w-0 flex-1 text-xs text-muted-foreground [contain:inline-size]">
              <span
                ref={messageEnd}
                data-topic-preview=""
                className="inline-block max-w-full truncate align-bottom"
              >
                = {summary}
              </span>
            </span>
          )}
          {!node.topic && children.length > 0 && (
            <span
              ref={messageEnd}
              className="ml-auto shrink-0 text-xs whitespace-nowrap text-muted-foreground"
            >
              {node.topics} {node.topics === 1 ? "topic" : "topics"} ·{" "}
              {node.messages} {node.messages === 1 ? "message" : "messages"}
            </span>
          )}
        </span>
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
            order={order}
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
  preferences = defaultTopicPreferences,
  onSelect,
}: {
  host: string
  topics: Topic[]
  search: string
  selectedPath?: string
  selectionPaused?: boolean
  preferences?: TopicPreferences
  onSelect: (path: string, id?: string) => void
}) {
  const root = useMemo(() => buildTree(host, topics), [host, topics])
  const expanded = ["broker"]
  if (preferences.autoExpand !== 0)
    autoExpandBranches(root, preferences.autoExpand, expanded)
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
        autoExpandedIds={expanded}
        selectedIds={
          selectedPath === undefined ? [] : [`topic:${selectedPath}`]
        }
        indent={14}
        showIcons={false}
      >
        <TreeView className="w-min min-w-full p-0">
          <TopicBranch
            node={root}
            level={0}
            path={[]}
            last
            selectionPaused={selectionPaused}
            order={preferences.topicOrder}
            onSelect={onSelect}
          />
        </TreeView>
      </TreeProvider>
    </ScrollArea>
  )
}
