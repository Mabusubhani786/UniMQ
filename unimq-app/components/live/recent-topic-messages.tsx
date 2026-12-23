"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { CopyIcon, DownloadIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
import { PayloadTree } from "./payload-tree"

type TopicSelection = NonNullable<ReturnType<typeof workspaceLive>["selected"]>

function SelectedMessage({ message }: { message: TopicSelection }) {
  const { payload, sequence, truncated } = message
  const [copyStatus, setCopyStatus] = useState("")
  const [filter, setFilter] = useState("")
  const jsonPane = useRef<HTMLPreElement>(null)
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
            collapsedWidth={164}
            expandedWidth={208}
            expandedOffset={38}
            classNames={{
              filterWrap: "h-8",
              buttonRow: "h-8",
              trigger: "h-8 px-3",
              bubble: "size-8",
              bubbleSurface: "size-8",
            }}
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
                ref={jsonPane}
                className="flex-1 overscroll-contain [&>code]:wrap-anywhere"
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
          <div
            ref={treePane}
            role="region"
            aria-labelledby="selected-payload-tree-title"
            tabIndex={0}
            className="min-h-0 flex-1 overflow-auto overscroll-contain rounded-xl bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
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
          </div>
        </section>
      </div>
      <SheetFooter className="shrink-0 border-t p-4">
        <p className="text-xs text-muted-foreground empty:hidden" role="status">
          {copyStatus}
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(preview)
                setCopyStatus("Copied")
              } catch {
                setCopyStatus("Clipboard access failed")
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
  message,
  selectedSequence,
  onSelect,
}: {
  topic: TopicSelection | null
  message: TopicSelection | null
  selectedSequence?: number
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
        className="min-w-0"
        role="region"
        aria-labelledby="live-messages-title"
      >
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle id="live-messages-title" role="heading" aria-level={2}>
            Latest 20 messages
          </CardTitle>
          {topic && (
            <GooeyInput
              placeholder="Filter messages"
              value={filter}
              onValueChange={setFilter}
              collapsedWidth={164}
              expandedWidth={150}
              expandedOffset={44}
            />
          )}
        </CardHeader>
        <CardContent className="grid min-w-0 gap-2">
          {!topic ? (
            <Empty title="Select a topic">
              Recent messages are kept for the active connection.
            </Empty>
          ) : matches?.length ? (
            <div
              role="group"
              aria-label="Recent topic messages"
              className="@container grid max-h-[36vh] gap-1 overflow-auto"
            >
              {matches.map((record) => (
                <SheetTrigger
                  key={record.sequence}
                  id={`${triggerPrefix}-${record.sequence}`}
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
                      (record.size ? `${record.size} bytes` : "Empty payload")}
                  </span>
                </SheetTrigger>
              ))}
            </div>
          ) : (
            <Empty title="No matching messages">
              Clear or change the message filter.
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
        ) : (
          <div className="px-4" role="status">
            {topic?.recent.some(
              (record) => record.sequence === selectedSequence
            )
              ? "Loading payload…"
              : "This message is no longer available."}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
