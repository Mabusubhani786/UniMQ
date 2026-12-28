"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { CopyIcon, DownloadIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ContentSkeleton } from "@/components/ui/skeleton"
import { History } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block"
import { GooeyInput } from "@/components/ui/gooey-input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Empty } from "@/components/workbench/ui"
import { formatJsonPayload } from "@/lib/format-json-payload"
import type { workspaceLive } from "@/server/workbench/broker"
import { PanelInfo } from "./panel-info"
import { PayloadTree } from "./payload-tree"
import { actionFailure, actionSuccess } from "./api"
import { ScrollArea } from "@/components/ui/scroll-area"

type TopicSelection = NonNullable<ReturnType<typeof workspaceLive>["selected"]>

function SelectedMessage({ message }: { message: TopicSelection }) {
  const { payload, sequence, truncated } = message
  const [filter, setFilter] = useState("")
  const jsonPane = useRef<HTMLDivElement>(null)
  const treePane = useRef<HTMLDivElement>(null)
  const preview = payload.text ?? payload.hex ?? ""
  const query = filter.trim().toLowerCase()
  const display = useMemo(
    () => (payload.json ? formatJsonPayload(payload.json) : preview),
    [payload.json, preview]
  )
  const lines = useMemo(
    () =>
      query
        ? display.split("\n").map((line) => ({
            line,
            match: line.toLowerCase().includes(query),
          }))
        : undefined,
    [display, query]
  )
  const format =
    payload.format === "json" ? "json" : payload.text === null ? "bin" : "txt"

  useEffect(() => {
    for (const pane of [jsonPane.current, treePane.current]) {
      if (!pane) continue
      const match = pane.querySelector("[data-payload-match]")
      pane.scrollTop = match
        ? pane.scrollTop +
          match.getBoundingClientRect().top -
          pane.getBoundingClientRect().top -
          12
        : 0
    }
  }, [query])

  function exportPayload() {
    const bytes = Uint8Array.from(atob(payload.base64), (byte) =>
      byte.charCodeAt(0)
    )
    const url = URL.createObjectURL(
      new Blob([bytes], {
        type:
          format === "json"
            ? "application/json"
            : format === "txt"
              ? "text/plain"
              : "application/octet-stream",
      })
    )
    const link = document.createElement("a")
    link.href = url
    link.download = `mqtt-message-${sequence}${truncated ? "-preview" : ""}.${format}`
    link.click()
    actionSuccess("Payload download started")
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">QoS {message.qos}</Badge>
          <Badge variant="outline">{message.size} bytes</Badge>
          {message.retained && <Badge variant="outline">Retained</Badge>}
          <time
            className="text-xs text-muted-foreground"
            dateTime={new Date(message.receivedAt).toISOString()}
          >
            {new Date(message.receivedAt).toLocaleTimeString()}
          </time>
        </div>
        {truncated && (
          <p className="text-xs text-muted-foreground">
            This earlier capture is incomplete.
          </p>
        )}
        {payload.text === null && (
          <p className="text-xs text-muted-foreground">Hexadecimal payload</p>
        )}
        {!!preview && (
          <GooeyInput
            placeholder="Filter payload"
            value={filter}
            onValueChange={setFilter}
          />
        )}
      </div>
      <div className="grid min-h-0 flex-1 grid-rows-2 gap-3 px-4 pb-4 sm:grid-cols-2 sm:grid-rows-1">
        <section className="flex min-h-0 min-w-0 flex-col gap-2">
          <h3 className="text-xs font-medium">
            {format === "json" ? "Formatted JSON" : "Payload"}
          </h3>
          {preview ? (
            <CodeBlock
              size="sm"
              className="min-h-0 flex-1 bg-(--payload-surface) text-[color:var(--payload-ink)]"
            >
              <CodeBlockContent
                scrollRef={jsonPane}
                className="flex-1"
                wrap
                aria-label={
                  format === "json" ? "Raw JSON payload" : "Raw payload"
                }
              >
                {lines
                  ? lines.map(({ line, match }, index) => (
                      <span className="min-w-0" key={index}>
                        {match ? (
                          <mark
                            data-payload-match
                            className="bg-primary text-primary-foreground"
                          >
                            {line}
                          </mark>
                        ) : (
                          line
                        )}
                        {index < lines.length - 1 && "\n"}
                      </span>
                    ))
                  : display}
              </CodeBlockContent>
            </CodeBlock>
          ) : (
            <p className="text-sm text-muted-foreground">Empty payload</p>
          )}
          {lines && !lines.some(({ match }) => match) && (
            <p className="text-xs text-muted-foreground" role="status">
              No matching payload lines
            </p>
          )}
        </section>
        <section className="flex min-h-0 min-w-0 flex-col gap-2">
          <h3 id="selected-payload-tree-title" className="text-xs font-medium">
            JSON tree
          </h3>
          <ScrollArea
            horizontal
            className="flex-1 rounded-xl bg-muted/50"
            viewportProps={{
              ref: treePane,
              role: "region",
              className: "overscroll-contain",
              "aria-labelledby": "selected-payload-tree-title",
            }}
          >
            {message.tree ? (
              <PayloadTree tree={message.tree} query={query} />
            ) : (
              <p className="p-3 text-sm text-muted-foreground">
                {format === "json"
                  ? "This JSON is too complex for the tree. Use Formatted JSON."
                  : "A tree is available for valid JSON payloads."}
              </p>
            )}
          </ScrollArea>
        </section>
      </div>
      <SheetFooter className="shrink-0 border-t p-4">
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(preview)
                actionSuccess("Copied to clipboard")
              } catch (error) {
                actionFailure("Couldn’t copy to clipboard", error)
              }
            }}
          >
            <CopyIcon data-icon="inline-start" />
            {truncated ? "Copy preview" : "Copy payload"}
          </Button>
          <Button type="button" onClick={exportPayload}>
            <DownloadIcon data-icon="inline-start" />
            {truncated ? "Export preview" : "Export payload"}
          </Button>
        </div>
      </SheetFooter>
    </>
  )
}

export function RecentTopicMessages({
  topic,
  loadingTopic,
  message,
  selectedSequence,
  selectionPaused = false,
  onSelect,
}: {
  loadingTopic: boolean
  topic: TopicSelection | null
  message: TopicSelection | null
  selectedSequence?: number
  selectionPaused?: boolean
  onSelect: (sequence: number | undefined) => void
}) {
  const triggerPrefix = useId()
  const [filter, setFilter] = useState("")
  const query = filter.trim().toLowerCase()
  const messages = topic?.recent.map((record) => ({
    ...record,
    time: new Date(record.receivedAt).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      fractionalSecondDigits: 3,
    }),
  }))
  const matches = messages?.filter(({ summary, time, qos, retained }) =>
    [summary, time, `qos ${qos}`, retained ? "retained" : ""].some((value) =>
      value.toLowerCase().includes(query)
    )
  )
  return (
    <Sheet
      onOpenChangeComplete={(open) => {
        if (!open) onSelect(undefined)
      }}
    >
      <Card
        id="live-messages-pane"
        className="live-workbench-pane min-w-0"
        size="sm"
        role="region"
        aria-labelledby="live-messages-title"
      >
        <CardHeader className="grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
          <div className="flex items-center gap-1">
            <CardTitle id="live-messages-title" role="heading" aria-level={2}>
              History
            </CardTitle>
            {topic && (
              <Badge variant="outline" className="h-4 min-w-5 justify-center rounded-full px-1 text-[10px] leading-none tabular-nums">
                {topic.recent.length}
                <span className="sr-only"> messages in history</span>
              </Badge>
            )}
            <PanelInfo title="Message history">
              Keeps up to 50 messages for the selected topic, newest first.
              When history is full, each new message replaces the oldest.
              Rows show receipt time, QoS, and a payload preview.
              Open a row to see the captured payload, message size, and retained
              status.
            </PanelInfo>
          </div>
          {topic && (
            <GooeyInput
              placeholder="Filter history"
              className="min-w-0 justify-end"
              classNames={{
                filterWrap: "min-w-0 max-w-full",
                buttonRow: "min-w-0",
                trigger: "px-2",
              }}
              collapsedWidth={112}
              expandedWidth={104}
              expandedOffset={32}
              value={filter}
              onValueChange={setFilter}
            />
          )}
        </CardHeader>
        <CardContent className="live-workbench-pane-content">
          {loadingTopic ? (
            <ContentSkeleton label="Loading history" />
          ) : !topic ? (
            <Empty title="Select a topic" icon={History}>
              Select a topic to see its recent messages.
            </Empty>
          ) : matches?.length ? (
            <ScrollArea
              className="live-workbench-scroll @container"
              viewportProps={{
                role: "region",
                "aria-label": "Topic message history",
              }}
            >
              <div className="grid grid-cols-1 gap-1">
                {matches.map((record) => (
                  <SheetTrigger
                    key={record.sequence}
                    id={`${triggerPrefix}-${record.sequence}`}
                    disabled={selectionPaused}
                    render={
                      <Button
                        type="button"
                        variant={
                          record.sequence === selectedSequence
                            ? "secondary"
                            : "ghost"
                        }
                        className="grid h-auto w-full min-w-0 grid-cols-[auto_1fr] justify-items-start gap-x-2 gap-y-1 py-2 text-left @min-[22rem]:flex @min-[22rem]:justify-start"
                      />
                    }
                    onClick={() => onSelect(record.sequence)}
                  >
                    <time
                      className="font-mono text-xs tabular-nums"
                      dateTime={new Date(record.receivedAt).toISOString()}
                    >
                      {record.time}
                    </time>
                    <Badge variant="outline">QoS {record.qos}</Badge>
                    <span className="col-span-2 max-w-full min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
                      {record.summary ||
                        (record.size
                          ? `${record.size} bytes`
                          : "Empty payload")}
                    </span>
                  </SheetTrigger>
                ))}
              </div>
            </ScrollArea>
          ) : messages?.length ? (
            <Empty title="No matching messages" icon={History}>
              Clear or change the message filter.
            </Empty>
          ) : (
            <Empty title="No messages yet" icon={History}>
              Messages for this topic will appear here as they arrive.
            </Empty>
          )}
        </CardContent>
      </Card>
      <SheetContent className="live-payload-sheet gap-0 data-[side=right]:w-full motion-reduce:transition-none data-[side=right]:sm:max-w-3xl">
        <SheetHeader className="shrink-0 p-4 pr-14">
          <SheetTitle>Selected message</SheetTitle>
          <SheetDescription className="font-mono text-xs break-all">
            {topic?.topic}
          </SheetDescription>
        </SheetHeader>
        {message ? (
          <SelectedMessage key={message.sequence} message={message} />
        ) : topic?.recent.some(
            (record) => record.sequence === selectedSequence
          ) ? (
          <div className="px-4">
            <ContentSkeleton label="Loading payload" />
          </div>
        ) : (
          <Empty title="Message unavailable" icon={History}>
            Select a newer message from History.
          </Empty>
        )}
      </SheetContent>
    </Sheet>
  )
}
