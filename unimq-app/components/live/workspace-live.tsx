"use client"

import Link from "next/link"
import { Search } from "lucide-react"
import { useActionState, useEffect, useRef, useState } from "react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
} from "@/components/ui/code-block"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Empty, ScreenHeader, Status } from "@/components/workbench/ui"
import { brokerTransports } from "@/lib/broker-endpoint"
import { formatJsonPayload } from "@/lib/format-json-payload"
import type { workspaceLive } from "@/server/workbench/broker"
import { api, errorText } from "./api"
import { Composer } from "./composer"
import { PayloadSchema } from "./payload-schema"
import { connectionCredentials, CredentialFields } from "./profiles"
import { TopicTree } from "./topic-tree"
import type { Profile, Template } from "./types"

type Snapshot = ReturnType<typeof workspaceLive>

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
  const [search, setSearch] = useState("")
  const [readError, setReadError] = useState("")
  const [startError, setStartError] = useState("")
  const attemptedOpen = useRef(false)
  const canOpenDirectly =
    openConnection &&
    secure &&
    !profile.username &&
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
    if (data.connected && !data.started)
      void api(root + "/start", { method: "POST" })
        .then(() => setStartError(""))
        .catch((error) => setStartError(errorText(error)))
  }, [data.connected, data.started, root])

  useEffect(() => {
    const controller = new AbortController()
    const url = selectedId
      ? `${root}?${new URLSearchParams({ selected: selectedId })}`
      : root
    let timer: ReturnType<typeof setTimeout>
    let interval = 1000
    async function refresh() {
      try {
        const latest = await api<Snapshot>(url, { signal: controller.signal })
        if (controller.signal.aborted) return
        setData(latest)
        interval = latest.connected ? 350 : 1000
        setReadError("")
      } catch (error) {
        if (!controller.signal.aborted) setReadError(errorText(error))
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, interval)
      }
    }
    void refresh()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [root, selectedId])

  const query = search.trim().toLowerCase()
  const topics = data.topics.filter(({ topic }) =>
    topic.toLowerCase().includes(query)
  )
  const selected = data.selected?.id === selectedId ? data.selected : null
  const payload = selected?.payload
  const preview =
    payload &&
    (payload.json
      ? formatJsonPayload(payload.json)
      : (payload.text ?? payload.hex))

  return (
    <section className="page-content">
      <ScreenHeader title={profile.name} subtitle="Live MQTT messages">
        <InputGroup className="w-full sm:w-56">
          <InputGroupAddon>
            <Search aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            id="live-topic-search"
            type="search"
            aria-label="Search topics"
            placeholder="Search topics"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </InputGroup>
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
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Topics</CardTitle>
          </CardHeader>
          <CardContent className="form-stack">
            {topics.length > 0 ? (
              <TopicTree
                host={profile.host}
                topics={topics}
                search={query}
                selectedId={selectedId}
                onSelect={setSelectedId}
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
        <div className="grid min-w-0 content-start gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Payload inspector</CardTitle>
            </CardHeader>
            <CardContent className="form-stack">
              {selected && preview !== null && preview !== undefined ? (
                <>
                  <p className="mono break-all">{selected.topic}</p>
                  <div className="actions">
                    <Badge variant="outline">QoS {selected.qos}</Badge>
                    <Badge variant="outline">{selected.size} bytes</Badge>
                    {selected.retained && (
                      <Badge variant="outline">Retained</Badge>
                    )}
                    <time
                      dateTime={new Date(selected.receivedAt).toISOString()}
                    >
                      {new Date(selected.receivedAt).toLocaleTimeString()}
                    </time>
                  </div>
                  {selected.truncated && (
                    <p className="muted">Preview limited to 16 KiB.</p>
                  )}
                  {payload?.format === "binary" && (
                    <p className="muted">Hexadecimal payload</p>
                  )}
                  {preview ? (
                    <CodeBlock>
                      <CodeBlockActions>
                        <CodeBlockCopyButton value={preview} />
                      </CodeBlockActions>
                      <CodeBlockContent wrap className="max-h-[55vh]">
                        {preview}
                      </CodeBlockContent>
                    </CodeBlock>
                  ) : (
                    <p className="muted">Empty payload</p>
                  )}
                  {payload?.format === "json" && !selected.truncated && (
                    <PayloadSchema
                      key={selected.id}
                      profilePath={profilePath}
                      messagePath={`${root}/payloads/${selected.id}`}
                    />
                  )}
                </>
              ) : (
                <Empty title="Select a topic">
                  The latest payload for that topic appears here.
                </Empty>
              )}
            </CardContent>
          </Card>
          {data.canPublish && (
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
          )}
        </div>
      </div>
    </section>
  )
}
