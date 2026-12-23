"use client"

import {
  TreeExpander,
  TreeLabel,
  TreeNode,
  TreeNodeContent,
  TreeNodeTrigger,
  TreeProvider,
  TreeView,
} from "@/components/ui/tree"
import type { PayloadNode } from "@/server/workbench/structured-payload"

function PayloadBranch({
  node,
  id,
  level,
  parentPath,
  last,
  query,
}: {
  node: PayloadNode
  id: string
  level: number
  parentPath: boolean[]
  last: boolean
  query: string
}) {
  const children = node.children ?? []
  const matches =
    query &&
    (node.label.toLowerCase().includes(query) ||
      node.text?.toLowerCase().includes(query))
  return (
    <TreeNode nodeId={id} level={level} parentPath={parentPath} isLast={last}>
      <TreeNodeTrigger
        hasChildren={children.length > 0}
        data-payload-match={matches || undefined}
        className="mono min-w-max items-start data-[payload-match=true]:bg-accent"
      >
        <TreeExpander hasChildren={children.length > 0} />
        <TreeLabel className="min-w-0 flex-[0_1_auto] font-medium">
          {node.label}
        </TreeLabel>
        {node.text !== undefined && (
          <span className="max-w-[36ch] wrap-anywhere whitespace-pre-wrap text-muted-foreground">
            {node.text}
          </span>
        )}
      </TreeNodeTrigger>
      <TreeNodeContent hasChildren={children.length > 0}>
        {children.map((child, index) => (
          <PayloadBranch
            key={index}
            id={`${id}.${index}`}
            node={child}
            level={level + 1}
            parentPath={level === 0 ? [] : [...parentPath, last]}
            last={index === children.length - 1}
            query={query}
          />
        ))}
      </TreeNodeContent>
    </TreeNode>
  )
}

function matchingTree(
  node: PayloadNode,
  query: string
): PayloadNode | undefined {
  const children = node.children
    ?.map((child) => matchingTree(child, query))
    .filter((child) => child !== undefined)
  if (
    children?.length ||
    node.label.toLowerCase().includes(query) ||
    node.text?.toLowerCase().includes(query)
  )
    return { ...node, children }
}

function collectBranches(node: PayloadNode, id: string, expanded: string[]) {
  if (!node.children?.length) return
  expanded.push(id)
  node.children.forEach((child, index) =>
    collectBranches(child, `${id}.${index}`, expanded)
  )
}

export function PayloadTree({
  tree,
  query,
}: {
  tree: PayloadNode
  query: string
}) {
  const visible = query ? matchingTree(tree, query) : tree
  if (!visible)
    return (
      <p className="p-3 text-sm text-muted-foreground">
        No matching keys or values
      </p>
    )
  const expanded = query ? [] : ["json"]
  if (query) collectBranches(visible, "json", expanded)
  return (
    <TreeProvider
      key={query}
      defaultExpandedIds={expanded}
      showIcons={false}
      indent={14}
      animateExpand={false}
    >
      <TreeView aria-label="JSON payload tree" className="w-max min-w-full p-1">
        <PayloadBranch
          id="json"
          node={visible}
          level={0}
          parentPath={[]}
          last
          query={query}
        />
      </TreeView>
    </TreeProvider>
  )
}
