"use client"

import { useRouter } from "next/navigation"
import {
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import { diffLines } from "diff"
import { CodeXml, FileDiff, Network, Pause, Play } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ContentSkeleton, Skeleton } from "@/components/ui/skeleton"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
} from "@/components/ui/code-block"
import { GooeyInput } from "@/components/ui/gooey-input"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import { ScrollArea } from "@/components/ui/scroll-area"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { TruncatedText } from "@/components/ui/truncated-text"
import { BrokerContext, Empty, ScreenHeader } from "@/components/workbench/ui"
import { formatJsonPayload } from "@/lib/format-json-payload"
import {
  currentTopicPreferences,
  defaultTopicPreferences,
  subscribeToTopicPreferences,
  type TopicPreferences,
} from "@/lib/topic-preferences"
import { initLiveDisplay, updateLiveDisplay } from "@/lib/live-display"
import type { workspaceLive } from "@/server/workbench/broker"
import { actionFailure, actionSuccess, api, errorText, takeProfileConnection } from "./api"
import { Composer } from "./composer"
import { LiveExport } from "./live-export"
import { PanelInfo } from "./panel-info"
import { RecentTopicMessages } from "./recent-topic-messages"
import { PayloadSchema } from "./payload-schema"
import { TopicTree } from "./topic-tree"
import type { Profile } from "./types"

type Snapshot = ReturnType<typeof workspaceLive>

type MessagePreview = Pick<
  NonNullable<Snapshot["selected"]>,
  "payload" | "truncated"
>

type PayloadMode = "raw" | "difference"
type WorkbenchPane = "topics" | "payload" | "history"

function MessagePayload({
  message,
  previous,
  children,
}: {
  message: MessagePreview
  previous: NonNullable<Snapshot["selected"]>["previousPayload"]
  children: ReactNode
}) {
  const { payload, truncated } = message
  const preview = payload.text ?? payload.hex
  const hasPayload = Boolean(preview)
  const canCompare = hasPayload && Boolean(previous) && !truncated
  const [selectedMode, setMode] = useState<PayloadMode>("raw")
  const mode = canCompare ? selectedMode : "raw"
  const rawLabel = payload.json ? "Show raw JSON" : "Show raw payload"
  const formatted = useMemo(
    () => (payload.json ? formatJsonPayload(payload.json) : preview),
    [payload.json, preview]
  )
  const difference = useMemo(() => {
    if (mode !== "difference" || !previous || truncated) return
    const before = previous.json
      ? formatJsonPayload(previous.json)
      : previous.text
    return diffLines(before, formatted ?? "", {
      maxEditLength: 2048,
      timeout: 50,
    })
  }, [mode, previous, truncated, formatted])
  const differenceStatus =
    mode !== "difference"
      ? undefined
      : !difference
        ? "This payload has too many changes to compare here."
        : difference.some(({ added, removed }) => added || removed)
          ? undefined
          : "No changes from the previous message."
  const [search, setSearch] = useState("")
  const viewport = useRef<HTMLDivElement>(null)
  const query = hasPayload ? search.trim().toLowerCase() : ""
  const lines = useMemo(
    () =>
      (difference
        ? difference.flatMap(({ added, removed, value }) => {
            const change = added
              ? ("added" as const)
              : removed
                ? ("removed" as const)
                : undefined
            const content = value.replace(/\n$/, "")
            const rows = change || query ? content.split("\n") : [content]
            return rows.map((line) => ({ line, change }))
          })
        : query
          ? formatted?.split("\n").map((line) => ({ line, change: undefined }))
          : undefined
      )?.map(({ line, change }) => ({
        line,
        change,
        match: Boolean(query) && line.toLowerCase().includes(query),
      })),
    [difference, formatted, query]
  )
  const matchCount = lines?.filter(({ match }) => match).length ?? 0

  useEffect(() => {
    const pane = viewport.current
    const match = pane?.querySelector("[data-payload-match]")
    if (pane && match) {
      pane.scrollTop +=
        match.getBoundingClientRect().top - pane.getBoundingClientRect().top - 8
    }
  }, [query, mode])

  return (
    <>
      <div className="actions">
        {children}
        {(preview || previous) && (
          <ToggleGroup
            aria-label="Payload view"
            value={[mode]}
            onValueChange={([next]) => {
              if (next === "raw" || next === "difference") setMode(next)
            }}
            multiple={false}
            size="sm"
            spacing={1}
            className="ms-auto [&_[aria-pressed=true]]:bg-primary [&_[aria-pressed=true]]:text-primary-foreground [&_[data-slot=toggle-group-item]]:px-0"
          >
            <Tooltip>
              <TooltipTrigger
                render={
                  <ToggleGroupItem
                    value="raw"
                    aria-label={rawLabel}
                    disabled={!hasPayload}
                  />
                }
              >
                <CodeXml aria-hidden="true" />
              </TooltipTrigger>
              <TooltipContent>{rawLabel}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger
                render={
                  <ToggleGroupItem
                    value="difference"
                    aria-label="Compare with the previous message"
                    disabled={!canCompare}
                  />
                }
              >
                <FileDiff aria-hidden="true" />
              </TooltipTrigger>
              <TooltipContent>Compare with the previous message</TooltipContent>
            </Tooltip>
          </ToggleGroup>
        )}
      </div>
      {truncated && (
        <p className="muted">This earlier capture is incomplete.</p>
      )}
      {payload.format === "binary" && (
        <p className="muted">Hexadecimal payload</p>
      )}
      {preview || previous ? (
        <CodeBlock
          size="sm"
          className="live-payload-code bg-(--payload-surface) text-[color:var(--payload-ink)]"
        >
          <CodeBlockHeader className="justify-end">
            <CodeBlockActions className="m-0 max-w-full flex-wrap justify-end">
              <GooeyInput
                iconOnly
                placeholder="Search payload"
                collapsedWidth={28}
                expandedWidth={112}
                expandedOffset={32}
                value={search}
                onValueChange={setSearch}
                disabled={!hasPayload}
                classNames={{ trigger: "px-2" }}
              />
              <CodeBlockCopyButton
                value={preview ?? ""}
                size="icon-sm"
                aria-label="Copy payload"
                title="Copy payload"
                disabled={!hasPayload}
              />
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent
            wrap
            scrollRef={viewport}
            aria-label={
              difference
                ? "Payload differences"
                : payload.json
                  ? "Formatted JSON payload"
                  : "Raw payload"
            }
            className="max-h-[clamp(8rem,44dvh,32rem)] min-h-[min(18rem,34dvh)]"
          >
            {lines?.length
              ? lines.map(({ line, change, match }, index) => (
                  <CodeBlockLine
                    variant={change}
                    className={
                      change === "added"
                        ? "bg-emerald-950 text-emerald-100 after:text-emerald-100"
                        : change === "removed"
                          ? "bg-red-950 text-red-100 after:text-red-100"
                          : undefined
                    }
                    style={
                      difference ? { paddingInlineStart: "1.5rem" } : undefined
                    }
                    key={index}
                    data-change={change}
                  >
                    {change && <span className="sr-only">{change} </span>}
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
                  </CodeBlockLine>
                ))
              : formatted || "This message has no content to display."}
          </CodeBlockContent>
          {differenceStatus && (
            <p role="status" className="px-3 pb-2 text-xs text-white/75">
              {differenceStatus}
            </p>
          )}
          {query && (
            <p role="status" className="px-3 pb-2 text-xs text-white/75">
              {matchCount
                ? `${matchCount} matching ${matchCount === 1 ? "line" : "lines"}`
                : "No matching payload lines"}
            </p>
          )}
        </CodeBlock>
      ) : (
        <Empty title="Empty payload" icon={CodeXml}>
          This message has no content to display.
        </Empty>
      )}
    </>
  )
}

export function WorkspaceLive({
  profile,
  initial,
  connecting,
  initialTopicPreferences = defaultTopicPreferences,
}: {
  profile: Profile
  initial: Snapshot
  connecting: boolean
  initialTopicPreferences?: TopicPreferences
}) {
  const router = useRouter()
  const profilePath = `/profiles/${profile.id}`
  const root = profilePath + "/live"
  const [{ visible: data, latest, paused }, updateDisplay] = useReducer(
    updateLiveDisplay,
    initial,
    initLiveDisplay
  )
  const queued = paused ? Math.max(0, latest.sequence - data.sequence) : 0
  const bufferAfter = paused ? data.sequence : undefined
  const pausedPercent =
    queued === 0
      ? 0
      : latest.pausedBuffer && latest.pausedBuffer.after === bufferAfter
        ? latest.pausedBuffer.percent
        : undefined
  const [selection, setSelection] = useState<{ path: string; id?: string }>()
  const selectedId =
    selection?.id ??
    data.topics.find(({ topic }) => topic === selection?.path)?.id
  const [selectedMessage, setSelectedMessage] = useState<number>()
  const [pane, setPane] = useState<WorkbenchPane>("topics")
  const paneSwitch = useRef<HTMLDivElement>(null)
  const inspectorHeading = useRef<HTMLDivElement>(null)
  const focusInspector = useRef(false)
  useEffect(() => {
    if (pane !== "payload" || !focusInspector.current) return
    focusInspector.current = false
    inspectorHeading.current?.focus()
  }, [pane])
  const [publishTopic, setPublishTopic] = useState("")
  const [search, setSearch] = useState("")
  const topicPreferences = useSyncExternalStore(
    subscribeToTopicPreferences,
    () => currentTopicPreferences() ?? initialTopicPreferences,
    () => initialTopicPreferences
  )
  const [readError, setReadError] = useState("")
  const [startError, setStartError] = useState("")
  const startingLive = useRef(false)
  const wasConnected = useRef(initial.connected)
  const disconnectRequested = useRef(false)
  const pendingConnect = useRef<ReturnType<typeof takeProfileConnection>>(undefined)
  const workbenchPath = `/workbench/${profile.id}`
  const awaitingBroker = connecting && !latest.connected

  useEffect(() => {
    if (!connecting) return
    pendingConnect.current ??= takeProfileConnection(profile.id)
    if (!pendingConnect.current && !initial.connected) {
      router.replace("/connections")
      return
    }
    let current = true
    void (pendingConnect.current ?? Promise.resolve(null)).then((error) => {
      if (!current || window.location.pathname !== workbenchPath) return
      if (error) {
        actionFailure("MQTT connection failed", error)
        router.replace("/connections")
      } else {
        if (pendingConnect.current) actionSuccess("MQTT connected", profile.name)
        window.history.replaceState(null, "", workbenchPath)
      }
    })
    return () => {
      current = false
    }
  }, [connecting, initial.connected, profile.id, profile.name, router, workbenchPath])

  async function disconnect() {
    if (disconnectRequested.current) return
    disconnectRequested.current = true
    router.replace("/connections")
    try {
      await api(profilePath + "/connection", { method: "DELETE" })
      actionSuccess("MQTT disconnected", profile.name)
      if (window.location.pathname === "/connections") router.refresh()
    } catch (error) {
      disconnectRequested.current = false
      actionFailure("Couldn’t disconnect MQTT", error)
    }
  }
  useEffect(() => {
    if (!latest.canStart || latest.started || startingLive.current) return
    startingLive.current = true
    void api(root + "/start", { method: "POST" })
      .then(() => setStartError(""))
      .catch((error) => setStartError(errorText(error)))
      .finally(() => {
        startingLive.current = false
      })
  }, [latest.canStart, latest.started, root])

  useEffect(() => {
    const params = new URLSearchParams()
    if (selectedId) params.set("selected", selectedId)
    if (selectedMessage !== undefined)
      params.set("message", String(selectedMessage))
    if (bufferAfter !== undefined)
      params.set("bufferAfter", String(bufferAfter))
    const query = params.toString()
    const events = new EventSource(
      `/api${root}/events${query ? `?${query}` : ""}`
    )
    events.onmessage = ({ data }) => {
      const snapshot = JSON.parse(data) as Snapshot
      if (wasConnected.current && !snapshot.connected) {
        if (!disconnectRequested.current) {
          actionFailure("MQTT connection lost", profile.name)
          router.replace("/connections")
        }
      }
      wasConnected.current = snapshot.connected
      updateDisplay({ type: "snapshot", snapshot })
      setReadError("")
    }
    events.onerror = () =>
      setReadError("Live updates interrupted. Reconnecting…")
    return () => events.close()
  }, [profile.name, root, selectedId, selectedMessage, bufferAfter, router])

  const query = search.trim().toLowerCase()
  const topics = useMemo(
    () =>
      query
        ? data.topics.filter(({ topic }) => topic.toLowerCase().includes(query))
        : data.topics,
    [data.topics, query]
  )
  const selected = data.selected?.id === selectedId ? data.selected : null
  const live = selected?.live ?? selected
  const loadingTopic =
    selectedId !== undefined &&
    !selected &&
    !readError &&
    data.topics.some(({ id }) => id === selectedId)
  const recent =
    selected && selected.sequence === selectedMessage ? selected : null

  return (
    <section className="page-content live-workbench">
      <ScreenHeader
        title={
          <BrokerContext
            name={profile.name}
            host={profile.host}
            connected={latest.connected}
            connecting={connecting}
          />
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <GooeyInput
            inputId="live-topic-search"
            placeholder="Search topics"
            value={search}
            onValueChange={setSearch}
          />
          <HoverCard>
            <HoverCardTrigger
              delay={160}
              render={
                <Button
                  type="button"
                  variant={paused ? "secondary" : "outline"}
                  size="sm"
                  disabled={!latest.connected}
                  aria-label={
                    paused
                      ? `Resume live updates, ${queued} queued`
                      : "Pause live updates"
                  }
                  onClick={() => updateDisplay({ type: "toggle" })}
                />
              }
            >
              {paused ? (
                <>
                  <Play className="size-3" aria-hidden="true" />
                  Resume <span className="tabular-nums">({queued})</span>
                </>
              ) : (
                <>
                  <Pause className="size-3" aria-hidden="true" />
                  Pause
                </>
              )}
            </HoverCardTrigger>
            <HoverCardContent className="w-56 space-y-1 rounded-xl p-3">
              <p className="font-medium">
                {paused
                  ? `${queued} queued ${queued === 1 ? "change" : "changes"}`
                  : "Pause live updates"}
              </p>
              {paused && pausedPercent === undefined ? (
                <Skeleton
                  className="h-3 w-28"
                  role="status"
                  aria-label="Measuring paused buffer"
                />
              ) : (
                <p className="text-xs text-muted-foreground">
                  {paused && pausedPercent !== undefined
                    ? `Paused buffer at ${pausedPercent > 0 && pausedPercent < 0.01 ? "<0.01" : pausedPercent.toFixed(2)}%.`
                    : "Freeze the display while the connection continues receiving messages."}
                </p>
              )}
              {paused && (
                <p className="text-xs text-muted-foreground">
                  Resume to apply the latest updates and select messages.
                </p>
              )}
            </HoverCardContent>
          </HoverCard>
        </div>
        {latest.connected && (
          <Button variant="outline" onClick={() => void disconnect()}>
            Disconnect
          </Button>
        )}
      </ScreenHeader>
      {(readError || startError) && (
        <Alert variant="destructive">
          <AlertDescription>
            {readError || startError}
          </AlertDescription>
        </Alert>
      )}
      <div ref={paneSwitch} className="workbench-pane-switch">
        <ToggleGroup
          value={[pane]}
          onValueChange={([next]) => {
            if (next === "topics" || next === "payload" || next === "history") setPane(next)
          }}
          variant="outline"
          multiple={false}
          aria-label="Workbench pane"
        >
          <ToggleGroupItem value="topics" aria-controls="live-topics-pane">Topics</ToggleGroupItem>
          <ToggleGroupItem value="payload" aria-controls="live-inspector-pane">Payload</ToggleGroupItem>
          <ToggleGroupItem value="history" aria-controls="live-messages-pane">History</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="live-workbench-layout" data-pane={pane}>
        <Card
          id="live-topics-pane"
          className="live-workbench-pane min-w-0"
          size="sm"
          role="region"
          aria-labelledby="live-topics-title"
        >
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <CardTitle id="live-topics-title" role="heading" aria-level={2}>
                Topics
              </CardTitle>
              <PanelInfo title="Topics">
                Each topic shows a preview of its latest message. Select a topic
                to inspect the full capture and message history.
              </PanelInfo>
            </div>
            <Composer
              profileId={profile.id}
              connected={latest.canPublish}
              topic={publishTopic}
              onTopicChange={setPublishTopic}
              onPublished={(path) => {
                if (paused) return
                setSelection({ path })
                setSelectedMessage(undefined)
              }}
            />
          </CardHeader>
          <CardContent className="live-workbench-pane-content">
            {topics.length > 0 ? (
              <TopicTree
                host={profile.host}
                topics={topics}
                search={query}
                preferences={topicPreferences}
                selectedPath={selection?.path}
                selectionPaused={paused}
                onSelect={(path, id) => {
                  setSelection({ path, id })
                  setSelectedMessage(undefined)
                  setPublishTopic(path.replace(/\/+$/, "") || path)
                  if (paneSwitch.current?.getClientRects().length) {
                    focusInspector.current = true
                    setPane("payload")
                  }
                }}
              />
            ) : (
              <Empty
                icon={Network}
                title={
                  awaitingBroker
                    ? "Connecting to broker…"
                    : data.topics.length ? "No matching topics" : "No messages yet"
                }
              >
                {data.topics.length
                  ? "Clear or change the topic filter."
                  : awaitingBroker
                    ? "Waiting for the broker to accept the connection."
                    : data.connected
                      ? "Topics appear as subscribed messages arrive."
                      : "Connect to see live topics."}
              </Empty>
            )}
          </CardContent>
        </Card>
        <div className="live-workbench-side">
          <Card
            id="live-inspector-pane"
            className="live-workbench-pane min-w-0"
            size="sm"
            role="region"
            aria-labelledby="live-inspector-title"
          >
            <CardHeader className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-1">
                <CardTitle
                  id="live-inspector-title"
                  ref={inspectorHeading}
                  tabIndex={-1}
                  role="heading"
                  aria-level={2}
                >
                  Payload inspector
                </CardTitle>
                <PanelInfo title="Payload inspector">
                  Inspect the selected topic’s latest payload and its MQTT
                  details. Use Search payload to find matching lines or Copy
                  payload to copy the captured content.
                </PanelInfo>
              </div>
              <LiveExport
                root={root}
                canStart={data.connected && Boolean(live?.size)}
                connectionName={profile.name}
                topic={
                  selected?.topic ??
                  data.topics.find(({ id }) => id === selectedId)?.topic
                }
              />
            </CardHeader>
            <ScrollArea
              className="live-workbench-pane-content live-workbench-scroll live-payload-details"
              viewportProps={{
                role: "region",
                "aria-label": "Payload details",
                className: "live-payload-viewport",
              }}
            >
              <CardContent className="form-stack live-payload-content grid-cols-1">
                {selected && live ? (
                  <>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                      <TruncatedText
                        className="mono"
                        text={selected.topic}
                        maxCharacters={72}
                      />
                      <CodeBlockCopyButton
                        key={selected.topic}
                        value={selected.topic}
                        size="icon-sm"
                        aria-label="Copy topic"
                        title="Copy topic"
                      />
                    </div>
                    <MessagePayload
                      key={`live-payload:${selected.id}`}
                      message={live}
                      previous={selected.previousPayload}
                    >
                      <Badge
                        variant={readError || paused ? "outline" : "secondary"}
                      >
                        {readError
                          ? "Reconnecting"
                          : paused
                            ? "Paused"
                            : "Live"}
                      </Badge>
                      <Badge variant="outline">QoS {live.qos}</Badge>
                      <Badge variant="outline">{live.size} bytes</Badge>
                      {live.retained && (
                        <Badge variant="outline">Retained</Badge>
                      )}
                      <time dateTime={new Date(live.receivedAt).toISOString()}>
                        {new Date(live.receivedAt).toLocaleTimeString()}
                      </time>
                    </MessagePayload>
                  </>
                ) : loadingTopic ? (
                  <ContentSkeleton label="Loading payload" />
                ) : (
                  <Empty title="Select a topic" icon={CodeXml}>
                    Select a topic to see its latest payload.
                  </Empty>
                )}
              </CardContent>
            </ScrollArea>
            {selected && live && (
              <CardFooter className="shrink-0 *:w-full">
                <PayloadSchema
                  key={selected.id}
                  available={live.payload.format === "json" && !live.truncated}
                  profilePath={profilePath}
                  messagePath={`${root}/payloads/${selected.id}`}
                  topic={selected.topic}
                />
              </CardFooter>
            )}
          </Card>
          <RecentTopicMessages
            key={selectedId}
            topic={selected}
            loadingTopic={loadingTopic}
            message={recent}
            selectedSequence={selectedMessage}
            selectionPaused={paused}
            onSelect={setSelectedMessage}
          />
        </div>
      </div>
    </section>
  )
}
