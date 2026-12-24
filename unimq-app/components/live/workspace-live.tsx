"use client"

import { useRouter } from "next/navigation"
import {
  useActionState,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react"
import { Pause, Play } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
} from "@/components/ui/code-block"
import { GooeyInput } from "@/components/ui/gooey-input"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import { ScrollArea } from "@/components/ui/scroll-area"
import { TruncatedText } from "@/components/ui/truncated-text"
import { BrokerContext, Empty, ScreenHeader } from "@/components/workbench/ui"
import { brokerTransports } from "@/lib/broker-endpoint"
import { allowsPlaintext } from "@/lib/plaintext-consent"
import { formatJsonPayload } from "@/lib/format-json-payload"
import { initLiveDisplay, updateLiveDisplay } from "@/lib/live-display"
import type { workspaceLive } from "@/server/workbench/broker"
import { actionFailure, actionSuccess, api, errorText } from "./api"
import { Composer } from "./composer"
import { LiveExport } from "./live-export"
import { PanelInfo } from "./panel-info"
import { RecentTopicMessages } from "./recent-topic-messages"
import { PayloadSchema } from "./payload-schema"
import { connectionCredentials, CredentialFields } from "./profiles"
import { TopicTree } from "./topic-tree"
import type { Profile, Template } from "./types"

type Snapshot = ReturnType<typeof workspaceLive>

type MessagePreview = Pick<
  NonNullable<Snapshot["selected"]>,
  "payload" | "truncated"
>

function MessagePayload({ message }: { message: MessagePreview }) {
  const { payload, truncated } = message
  const preview = payload.text ?? payload.hex
  const display = useMemo(
    () => (payload.json ? formatJsonPayload(payload.json) : preview),
    [payload.json, preview]
  )
  const [search, setSearch] = useState("")
  const viewport = useRef<HTMLDivElement>(null)
  const query = search.trim().toLowerCase()
  const lines = useMemo(
    () =>
      query
        ? display?.split("\n").map((line) => ({
            line,
            match: line.toLowerCase().includes(query),
          }))
        : undefined,
    [display, query]
  )
  const matchCount = lines?.filter(({ match }) => match).length ?? 0

  useEffect(() => {
    const pane = viewport.current
    const match = pane?.querySelector("[data-payload-match]")
    if (pane && match) {
      pane.scrollTop +=
        match.getBoundingClientRect().top - pane.getBoundingClientRect().top - 8
    }
  }, [query])

  return (
    <>
      {truncated && (
        <p className="muted">This earlier capture is incomplete.</p>
      )}
      {payload.format === "binary" && (
        <p className="muted">Hexadecimal payload</p>
      )}
      {preview ? (
        <CodeBlock
          size="sm"
          className="bg-(--payload-surface) text-[color:var(--payload-ink)]"
        >
          <CodeBlockHeader className="justify-end gap-1">
            <CodeBlockActions className="m-0 max-w-full flex-wrap justify-end">
              <GooeyInput
                iconOnly
                placeholder="Search payload"
                collapsedWidth={28}
                expandedWidth={112}
                expandedOffset={32}
                value={search}
                onValueChange={setSearch}
                classNames={{ trigger: "px-2" }}
              />
              <CodeBlockCopyButton
                value={preview}
                size="icon-sm"
                aria-label="Copy payload"
                title="Copy payload"
              />
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent
            wrap
            scrollRef={viewport}
            aria-label={
              payload.format === "json" ? "Raw JSON payload" : "Raw payload"
            }
            className="max-h-[clamp(6rem,32dvh,24rem)]"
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
          {query && (
            <p role="status" className="px-3 pb-2 text-xs text-white/75">
              {matchCount
                ? `${matchCount} matching ${matchCount === 1 ? "line" : "lines"}`
                : "No matching payload lines"}
            </p>
          )}
        </CodeBlock>
      ) : (
        <p className="muted">Empty payload</p>
      )}
    </>
  )
}

export function WorkspaceLive({
  profile,
  initial,
  openConnection,
  savedTemplates,
}: {
  profile: Profile
  initial: Snapshot
  openConnection: boolean
  savedTemplates: Template[]
}) {
  const router = useRouter()
  const profilePath = `/profiles/${profile.id}`
  const root = profilePath + "/live"
  const secure = brokerTransports[profile.transport].secure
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
  const [publishTopic, setPublishTopic] = useState("")
  const [search, setSearch] = useState("")
  const [readError, setReadError] = useState("")
  const [startError, setStartError] = useState("")
  const attemptedOpen = useRef(false)
  const startingLive = useRef(false)
  const wasConnected = useRef(initial.connected)
  const disconnectRequested = useRef(false)
  const canTryDirectly =
    openConnection &&
    (!profile.username || profile.hasSavedPassword) &&
    profile.connection.state === "disconnected"
  const [opening, setOpening] = useState(canTryDirectly)
  const [openError, setOpenError] = useState("")
  const [connectionError, changeConnection, connecting] = useActionState(
    async (_: string, fields: FormData) => {
      const disconnect = fields.get("operation") === "disconnect"
      try {
        if (disconnect) {
          disconnectRequested.current = true
          await api(profilePath + "/connection", { method: "DELETE" })
          actionSuccess("MQTT disconnected", profile.name)
          router.push("/connections")
        } else {
          const credentials = await connectionCredentials(fields)
          await api(profilePath + "/connect", {
            method: "POST",
            body: JSON.stringify({
              ...credentials,
              rememberPassword: Boolean(credentials.password),
            }),
          })
          actionSuccess("MQTT connected", profile.name)
        }
        setOpenError("")
        return ""
      } catch (error) {
        if (disconnect) disconnectRequested.current = false
        return actionFailure(
          disconnect ? "Couldn’t disconnect MQTT" : "MQTT connection failed",
          error
        )
      } finally {
        router.refresh()
      }
    },
    ""
  )
  useEffect(() => {
    if (!openConnection || attemptedOpen.current) return
    attemptedOpen.current = true
    const url = new URL(window.location.href)
    url.searchParams.delete("open")
    window.history.replaceState(null, "", url)
    const allowPlaintext = !secure && allowsPlaintext(profile)
    const attempt =
      canTryDirectly && (secure || allowPlaintext)
        ? api(profilePath + "/connect", {
            method: "POST",
            body: JSON.stringify({ allowPlaintext }),
          })
            .then(() => actionSuccess("MQTT connected", profile.name))
            .catch((error) =>
              setOpenError(actionFailure("MQTT connection failed", error))
            )
        : Promise.resolve()
    void attempt.finally(() => setOpening(false))
  }, [canTryDirectly, openConnection, profile, profilePath, secure])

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
    const events = new EventSource(
      `/api${root}/events${params.size ? `?${params}` : ""}`
    )
    events.onmessage = ({ data }) => {
      const snapshot = JSON.parse(data) as Snapshot
      if (wasConnected.current && !snapshot.connected) {
        if (!disconnectRequested.current) {
          actionFailure("MQTT connection lost", profile.name)
          router.push("/connections")
          router.refresh()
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
  const topics = data.topics.filter(({ topic }) =>
    topic.toLowerCase().includes(query)
  )
  const selected = data.selected?.id === selectedId ? data.selected : null
  const live = selected?.live ?? selected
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
              <p className="text-xs text-muted-foreground">
                {paused
                  ? pausedPercent === undefined
                    ? "Measuring paused buffer…"
                    : `Paused buffer at ${pausedPercent > 0 && pausedPercent < 0.01 ? "<0.01" : pausedPercent.toFixed(2)}%.`
                  : "Freeze the display while the connection continues receiving messages."}
              </p>
              {paused && (
                <p className="text-xs text-muted-foreground">
                  Resume to apply the latest updates and select messages.
                </p>
              )}
            </HoverCardContent>
          </HoverCard>
        </div>
        {latest.connected && (
          <form action={changeConnection}>
            <Button
              type="submit"
              variant="outline"
              disabled={connecting}
              name="operation"
              value="disconnect"
            >
              Disconnect
            </Button>
          </form>
        )}
      </ScreenHeader>
      {(readError ||
        startError ||
        connectionError ||
        (!data.connected && openError)) && (
        <Alert variant="destructive">
          <AlertDescription>
            {readError || startError || connectionError || openError}
          </AlertDescription>
        </Alert>
      )}
      {!data.connected && !opening && (
        <Card className="mb-4 max-w-xl">
          <CardHeader>
            <CardTitle>Connect to {profile.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="form-stack" action={changeConnection}>
              <CredentialFields
                secure={secure}
                includePassword={Boolean(profile.username)}
                hasSavedPassword={profile.hasSavedPassword}
                profile={profile}
              />
              <div className="actions">
                <Button type="submit" disabled={connecting}>
                  Connect
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
      <div className="live-workbench-layout">
        <Card
          className="live-workbench-pane min-w-0"
          size="sm"
          role="region"
          aria-labelledby="live-topics-title"
        >
          <CardHeader>
            <div className="flex items-center gap-1">
              <CardTitle id="live-topics-title" role="heading" aria-level={2}>
                Topics
              </CardTitle>
              <PanelInfo title="Topics">
                Browse the topics seen on this connection. Select a topic to
                open its latest payload and recent message history.
              </PanelInfo>
            </div>
          </CardHeader>
          <CardContent className="live-workbench-pane-content">
            {topics.length > 0 ? (
              <TopicTree
                host={profile.host}
                topics={topics}
                search={query}
                selectedPath={selection?.path}
                selectionPaused={paused}
                onSelect={(path, id) => {
                  setSelection({ path, id })
                  setSelectedMessage(undefined)
                  setPublishTopic(path.replace(/\/+$/, "") || path)
                }}
              />
            ) : (
              <Empty
                title={
                  data.topics.length ? "No matching topics" : "No messages yet"
                }
              >
                {!data.topics.length &&
                  (data.connected
                    ? "Topics appear as subscribed messages arrive."
                    : "Connect to see live topics.")}
              </Empty>
            )}
          </CardContent>
        </Card>
        <div className="live-workbench-side">
          <Card
            className="live-workbench-pane min-w-0"
            size="sm"
            role="region"
            aria-labelledby="live-inspector-title"
          >
            <CardHeader className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-1">
                <CardTitle
                  id="live-inspector-title"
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
                connected={data.connected}
                connectionName={profile.name}
                topic={
                  selected?.topic ??
                  data.topics.find(({ id }) => id === selectedId)?.topic
                }
              />
            </CardHeader>
            <ScrollArea
              className="live-workbench-pane-content live-workbench-scroll"
              viewportProps={{
                role: "region",
                "aria-label": "Payload details",
              }}
            >
              <CardContent className="form-stack grid-cols-1">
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
                    <div className="actions">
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
                    </div>
                    <MessagePayload
                      key={`live-payload:${selected.id}`}
                      message={live}
                    />
                    <PayloadSchema
                      key={selected.id}
                      available={
                        live.payload.format === "json" && !live.truncated
                      }
                      profilePath={profilePath}
                      messagePath={`${root}/payloads/${selected.id}`}
                    />
                  </>
                ) : (
                  <Empty title="Select a topic">
                    Select a topic to see its latest payload.
                  </Empty>
                )}
              </CardContent>
            </ScrollArea>
          </Card>
          <RecentTopicMessages
            key={selectedId}
            topic={selected}
            message={recent}
            selectedSequence={selectedMessage}
            selectionPaused={paused}
            onSelect={setSelectedMessage}
          />
        </div>
      </div>
      <Composer
        profileId={profile.id}
        profileName={profile.name}
        connected={latest.canPublish}
        topic={publishTopic}
        onTopicChange={setPublishTopic}
        onPublished={(path) => {
          if (paused) return
          setSelection({ path })
          setSelectedMessage(undefined)
        }}
        savedTemplates={savedTemplates}
      />
    </section>
  )
}
