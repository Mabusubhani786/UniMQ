"use client"

import Link from "next/link"
import { useActionState, useEffect, useRef, useState } from "react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
} from "@/components/ui/code-block"
import { GooeyInput } from "@/components/ui/gooey-input"
import { Empty, ScreenHeader, Status } from "@/components/workbench/ui"
import { brokerTransports } from "@/lib/broker-endpoint"
import { formatJsonPayload } from "@/lib/format-json-payload"
import type { workspaceLive } from "@/server/workbench/broker"
import { api, errorText } from "./api"
import { Composer } from "./composer"
import { LiveExport } from "./live-export"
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
  const display = payload.json ? formatJsonPayload(payload.json) : preview

  return (
    <>
      {truncated && <p className="muted">This earlier capture is incomplete.</p>}
      {payload.format === "binary" && (
        <p className="muted">Hexadecimal payload</p>
      )}
      {preview ? (
        <CodeBlock className="bg-(--payload-surface) text-[color:var(--payload-ink)]">
          <CodeBlockActions>
            <CodeBlockCopyButton
              value={preview}
              aria-label="Copy payload"
              title="Copy payload"
            />
          </CodeBlockActions>
          <CodeBlockContent
            wrap
            aria-label={
              payload.format === "json" ? "Raw JSON payload" : "Raw payload"
            }
            className="max-h-[45vh] min-h-28 overscroll-contain"
          >
            {display}
          </CodeBlockContent>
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
  const profilePath = `/profiles/${profile.id}`
  const root = profilePath + "/live"
  const secure = brokerTransports[profile.transport].secure
  const [data, setData] = useState(initial)
  const [selectedId, setSelectedId] = useState<string>()
  const [selectedMessage, setSelectedMessage] = useState<number>()
  const [search, setSearch] = useState("")
  const [readError, setReadError] = useState("")
  const [startError, setStartError] = useState("")
  const attemptedOpen = useRef(false)
  const startingLive = useRef(false)
  const canOpenDirectly =
    openConnection &&
    secure &&
    (!profile.username || profile.hasSavedPassword) &&
    profile.connection.state === "disconnected"
  const [opening, setOpening] = useState(canOpenDirectly)
  const [connectionError, changeConnection, connecting] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        if (fields.get("operation") === "disconnect") {
          await api(profilePath + "/connection", { method: "DELETE" })
          setSelectedId(undefined)
        } else {
          await api(profilePath + "/connect", {
            method: "POST",
            body: JSON.stringify(await connectionCredentials(fields)),
          })
        }
        return ""
      } catch (error) {
        return errorText(error)
      }
    },
    ""
  )
  const [openError, setOpenError] = useState("")

  useEffect(() => {
    if (!openConnection || attemptedOpen.current) return
    attemptedOpen.current = true
    const url = new URL(window.location.href)
    url.searchParams.delete("open")
    window.history.replaceState(null, "", url)
    if (canOpenDirectly)
      void api(profilePath + "/connect", { method: "POST", body: "{}" })
        .catch((error) => setOpenError(errorText(error)))
        .finally(() => setOpening(false))
  }, [canOpenDirectly, openConnection, profilePath])

  useEffect(() => {
    if (!data.canStart || data.started || startingLive.current) return
    startingLive.current = true
    void api(root + "/start", { method: "POST" })
      .then(() => setStartError(""))
      .catch((error) => setStartError(errorText(error)))
      .finally(() => {
        startingLive.current = false
      })
  }, [data.canStart, data.started, root])

  useEffect(() => {
    const params = new URLSearchParams()
    if (selectedId) params.set("selected", selectedId)
    if (selectedMessage !== undefined)
      params.set("message", String(selectedMessage))
    const events = new EventSource(
      `/api${root}/events${params.size ? `?${params}` : ""}`
    )
    events.onmessage = ({ data }) => {
      setData(JSON.parse(data) as Snapshot)
      setReadError("")
    }
    events.onerror = () =>
      setReadError("Live updates interrupted. Reconnecting…")
    return () => events.close()
  }, [root, selectedId, selectedMessage])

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
      <ScreenHeader title={profile.name} subtitle="Live MQTT messages">
        <GooeyInput
          inputId="live-topic-search"
          placeholder="Search topics"
          value={search}
          onValueChange={setSearch}
          collapsedWidth={166}
          expandedWidth={160}
          expandedOffset={44}
        />
        <div className="actions">
          <Status tone={data.connected ? "good" : "neutral"}>
            {data.connected
              ? "Connected"
              : opening || connecting
                ? "Connecting"
                : "Disconnected"}
          </Status>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href={`/connections/${profile.id}`} />}
          >
            Connection settings
          </Button>
          {data.connected && (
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
        </div>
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
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1.55fr)_minmax(0,1.1fr)]">
        <Card
          className="min-w-0"
          role="region"
          aria-labelledby="live-topics-title"
        >
          <CardHeader>
            <CardTitle id="live-topics-title" role="heading" aria-level={2}>
              Topics
            </CardTitle>
          </CardHeader>
          <CardContent className="form-stack">
            {topics.length > 0 ? (
              <TopicTree
                host={profile.host}
                topics={topics}
                search={query}
                selectedId={selectedId}
                onSelect={(id) => {
                  setSelectedId(id)
                  setSelectedMessage(undefined)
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
        <Card
          className="min-w-0"
          role="region"
          aria-labelledby="live-inspector-title"
        >
          <CardHeader className="flex flex-wrap items-start justify-between gap-2">
            <CardTitle id="live-inspector-title" role="heading" aria-level={2}>
              Payload inspector
            </CardTitle>
            <LiveExport root={root} connected={data.connected} />
          </CardHeader>
          <CardContent className="form-stack">
            {selected && live ? (
              <>
                <div className="flex items-start gap-2">
                  <p className="mono min-w-0 flex-1 break-all">
                    {selected.topic}
                  </p>
                  <CodeBlockCopyButton
                    key={selected.topic}
                    value={selected.topic}
                    aria-label="Copy topic"
                    title="Copy topic"
                  />
                </div>
                <div className="actions">
                  <Badge variant={readError ? "outline" : "secondary"}>
                    {readError ? "Reconnecting" : "Live"}
                  </Badge>
                  <Badge variant="outline">QoS {live.qos}</Badge>
                  <Badge variant="outline">{live.size} bytes</Badge>
                  {live.retained && <Badge variant="outline">Retained</Badge>}
                  <time dateTime={new Date(live.receivedAt).toISOString()}>
                    {new Date(live.receivedAt).toLocaleTimeString()}
                  </time>
                </div>
                <MessagePayload key={`live-payload:${selected.id}`} message={live} />
                <PayloadSchema
                  key={selected.id}
                  available={live.payload.format === "json" && !live.truncated}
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
          {data.canPublish && (
            <CardFooter className="mt-auto">
              <Composer
                profileId={profile.id}
                profileName={profile.name}
                connected={data.connected}
                initial={{
                  topic: selected?.topic ?? "",
                  payload: "",
                  encoding: "utf8",
                  qos: 0,
                  retain: false,
                }}
                savedTemplates={savedTemplates}
              />
            </CardFooter>
          )}
        </Card>
        <RecentTopicMessages
          key={selectedId}
          topic={selected}
          message={recent}
          selectedSequence={selectedMessage}
          onSelect={setSelectedMessage}
        />
      </div>
    </section>
  )
}
