"use client"

import { useCallback, useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Empty, ScreenHeader, Status } from "@/components/workbench/ui"
import { api, errorText } from "./api"
import { Composer } from "./composer"
import { PayloadSchema } from "./payload-schema"
import { StructuredPayload } from "./structured-payload"
import type {
  History,
  Message,
  Profile,
  Subscription,
  Template,
  Topics,
} from "./types"
import type { topicActivity } from "@/server/workbench/history"

type Query = {
  topic: string
  text: string
  direction: string
  pinned: boolean
  regex: string
  jsonPointer: string
  jsonLiteral: string
}
interface SavedSearch {
  id: string
  name: string
  query: Partial<Omit<Query, "pinned">> & { pinned?: string }
}
const emptyQuery = {
  topic: "",
  text: "",
  direction: "",
  pinned: false,
  regex: "",
  jsonPointer: "",
  jsonLiteral: "",
}

function searchParams(query: Query, before?: number) {
  const params = new URLSearchParams()
  if (query.topic) params.set("topic", query.topic)
  if (query.text) params.set("text", query.text)
  if (query.direction) params.set("direction", query.direction)
  if (query.pinned) params.set("pinned", "true")
  if (query.regex) params.set("regex", query.regex)
  if (query.jsonLiteral) {
    params.set("jsonPointer", query.jsonPointer)
    params.set("jsonLiteral", query.jsonLiteral)
  }
  if (before) params.set("before", String(before))
  return params
}

export function Session({
  profile,
  initial,
  initialTopics,
  initialSubscriptions,
  templates,
  savedSearches,
  historyOnly = false,
}: {
  profile: Profile
  initial: History
  initialTopics: Topics
  initialSubscriptions: Subscription[]
  templates: Template[]
  savedSearches: SavedSearch[]
  historyOnly?: boolean
}) {
  const [rows, setRows] = useState(initial)
  const [topology, setTopology] = useState(initialTopics)
  const [parent, setParent] = useState<string | null>(null)
  const [subscriptions, setSubscriptions] = useState(initialSubscriptions)
  const [connection, setConnection] = useState(profile.connection)
  const [query, setQuery] = useState<Query>(emptyQuery)
  const [activeQuery, setActiveQuery] = useState<Query>(emptyQuery)
  const [saved, setSaved] = useState(savedSearches)
  const [selected, setSelected] = useState<Message>()
  const [view, setView] = useState<"text" | "hex" | "base64">("text")
  const [pane, setPane] = useState("messages")
  const [paused, setPaused] = useState(false)
  const [pointer, setPointer] = useState("")
  const [extraction, setExtraction] = useState<{
    id: string
    pointer: string
    value: string
  }>()
  const [activity, setActivity] = useState<{
    path: string
    report: ReturnType<typeof topicActivity>
  }>()
  const [branchPreview, setBranchPreview] = useState<{
    path: string
    content: string
  }>()
  const [feedback, setFeedback] = useState("")
  const [error, setError] = useState("")
  const root = `/profiles/${profile.id}`
  const connected = connection.state === "connected"
  const refresh = useCallback(
    async (filter = activeQuery, before?: number, signal?: AbortSignal) => {
      const result = await api<History>(
        `${root}/history?${searchParams(filter, before)}`,
        { signal }
      )
      setRows(result)
    },
    [activeQuery, root]
  )

  useEffect(() => {
    if (historyOnly || paused) return
    const controller = new AbortController()
    let updating = false
    const timer = setInterval(async () => {
      if (updating) return
      updating = true
      try {
        const params = new URLSearchParams()
        if (parent !== null) params.set("parent", parent)
        const [, current, nodes] = await Promise.all([
          refresh(activeQuery, undefined, controller.signal),
          api<Profile>(root, { signal: controller.signal }),
          api<Topics>(`${root}/topics?${params}`, {
            signal: controller.signal,
          }),
        ])
        setConnection(current.connection)
        setTopology(nodes)
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error))
      } finally {
        updating = false
      }
    }, 2000)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [root, refresh, activeQuery, historyOnly, paused, parent])

  async function run(action: () => Promise<void>) {
    setError("")
    setFeedback("")
    try {
      await action()
    } catch (error) {
      setError(errorText(error))
    }
  }

  function apply(value: Query) {
    setQuery(value)
    setActiveQuery(value)
    return refresh(value)
  }

  function showTopics(next: string | null, after?: string) {
    return run(async () => {
      const params = new URLSearchParams()
      if (next !== null) params.set("parent", next)
      if (after !== undefined) params.set("after", after)
      setTopology(await api<Topics>(`${root}/topics?${params}`))
      setParent(next)
    })
  }

  function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    void run(async () => {
      const result = await api<{ records: Subscription[] }>(
        root + "/subscriptions",
        {
          method: "POST",
          body: JSON.stringify({
            filter: fields.get("filter"),
            qos: Number(fields.get("qos")),
          }),
        }
      )
      setSubscriptions(result.records)
      form.reset()
    })
  }

  async function inspect(id: string) {
    await run(async () => {
      const record = await api<Message>(
        `${root}/history/${encodeURIComponent(id)}`
      )
      setSelected(record)
      setPointer("")
      setExtraction(undefined)
      setView(record.payload.text !== null ? "text" : "base64")
      setPane("payload")
    })
  }

  const currentPayload = selected?.payload[view]
  const extracted =
    extraction?.id === selected?.id && extraction?.pointer === pointer
      ? extraction?.value
      : undefined
  const payload = selected && {
    topic: selected.topic,
    properties: selected.properties,
    payload: selected.payload.base64,
    encoding: "base64" as const,
    qos: selected.qos,
    retain: Boolean(selected.retained),
  }
  return (
    <section className="page-content live-session">
      <ScreenHeader
        title={historyOnly ? "History & Search" : "Workbench"}
        scope={profile.name}
      >
        <Button
          variant="outline"
          render={<Link href={`/connections/${profile.id}`} />}
        >
          Broker profile
        </Button>
        {!historyOnly && (
          <>
            <Status tone={connected ? "good" : "neutral"}>
              {connection.state}
            </Status>
            <Button
              variant="outline"
              aria-pressed={paused}
              onClick={() => setPaused(!paused)}
            >
              {paused ? "Resume display" : "Pause display"}
            </Button>
            <Composer
              profileId={profile.id}
              connected={connected}
              initial={{
                topic:
                  activeQuery.topic.includes("+") ||
                  activeQuery.topic.includes("#")
                    ? ""
                    : activeQuery.topic,
                payload: "",
                encoding: "utf8",
                qos: 0,
                retain: false,
              }}
              savedTemplates={templates}
              onPublished={() => void run(() => refresh())}
            />
          </>
        )}
      </ScreenHeader>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {feedback && <p role="status">{feedback}</p>}
      {!historyOnly && (
        <details className="glass-card live-panel">
          <summary>Subscriptions</summary>
          <form className="form-stack" onSubmit={subscribe}>
            <label>
              Topic filter
              <input
                name="filter"
                placeholder="factory/#"
                required
                className="mono"
              />
            </label>
            <label>
              QoS
              <select name="qos">
                <option>0</option>
                <option>1</option>
                <option>2</option>
              </select>
            </label>
            <Button type="submit" disabled={!connected}>
              Subscribe
            </Button>
          </form>
          <ul className="plain-list">
            {subscriptions
              .filter((item) => item.desired || item.state === "unknown")
              .map((item) => (
                <li key={item.id}>
                  <code>{item.filter}</code>{" "}
                  <Status>
                    {item.state}
                    {item.grantedQos !== null && ` · QoS ${item.grantedQos}`}
                  </Status>
                  <Button
                    variant="ghost"
                    disabled={!connected}
                    onClick={() =>
                      void run(async () => {
                        const result = await api<{ records: Subscription[] }>(
                          `${root}/subscriptions/${item.id}`,
                          { method: "DELETE" }
                        )
                        setSubscriptions(result.records)
                      })
                    }
                  >
                    Unsubscribe
                  </Button>
                </li>
              ))}
          </ul>
        </details>
      )}
      <div className="mobile-workbench-tabs">
        <div className="glass-tabs" role="group" aria-label="Workbench panes">
          {(historyOnly
            ? ["messages", "payload"]
            : ["topics", "messages", "payload"]
          ).map((key) => (
            <button
              key={key}
              aria-pressed={pane === key}
              onClick={() => setPane(key)}
            >
              {key[0]?.toUpperCase()}
              {key.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div
        className={
          historyOnly
            ? "workbench live-workbench live-history"
            : "workbench live-workbench"
        }
        data-mobile-pane={pane}
      >
        {!historyOnly && (
          <aside className="topic-pane pane" aria-label="Topics">
            <div className="pane-heading">
              <h2>Topics</h2>
            </div>
            <div className="live-panel">
              {parent !== null && (
                <div className="form-stack">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void run(async () => {
                        const query = new URLSearchParams({
                          path: parent,
                          payloads: "true",
                        })
                        const branch = await api<object>(
                          `${root}/topics/branch?${query}`
                        )
                        setBranchPreview({
                          path: parent,
                          content: JSON.stringify(branch, null, 2),
                        })
                      })
                    }
                  >
                    Preview branch copy
                  </Button>
                  {branchPreview?.path === parent && (
                    <>
                      <textarea
                        aria-label="Branch JSON preview"
                        readOnly
                        value={branchPreview.content}
                        rows={6}
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          void run(async () => {
                            await navigator.clipboard.writeText(
                              branchPreview.content
                            )
                            setFeedback("Topic branch copied")
                          })
                        }
                      >
                        Copy branch JSON
                      </Button>
                    </>
                  )}
                </div>
              )}
              {parent !== null && (
                <Button
                  variant="ghost"
                  onClick={() =>
                    void showTopics(
                      parent.includes("/")
                        ? parent.slice(0, parent.lastIndexOf("/"))
                        : null
                    )
                  }
                >
                  Up one level
                </Button>
              )}
              {parent !== null && (
                <p className="mono muted">{parent || "(empty level)"}</p>
              )}
              {activity && (
                <figure className="form-stack">
                  <figcaption>
                    Retained activity for <code>{activity.path}</code> · 5
                    minute buckets
                  </figcaption>
                  <ol
                    className="topic-activity"
                    aria-label="Retained message counts from oldest to newest"
                  >
                    {activity.report.buckets.map(({ start, count }) => {
                      const label = `${new Date(start).toISOString()} · ${count} retained messages`
                      return (
                        <li
                          key={start}
                          title={label}
                          data-level={
                            count === 0 ? 0 : count < 5 ? 1 : count < 25 ? 2 : 3
                          }
                        >
                          <span className="sr-only">{label}</span>
                        </li>
                      )
                    })}
                  </ol>
                </figure>
              )}
              <ul className="plain-list">
                {topology.records.map((node) => (
                  <li key={node.path}>
                    <button
                      type="button"
                      className="topic-button mono"
                      title={node.path}
                      onClick={() => {
                        void showTopics(node.path)
                        if (node.concrete)
                          void run(() =>
                            apply({ ...activeQuery, topic: node.path })
                          )
                      }}
                    >
                      {node.path.split("/").at(-1) || "(empty level)"}
                    </button>
                    {node.concrete === 1 && (
                      <>
                        <span className="muted">{node.count} observed</span>
                        {node.lastSeen !== null && (
                          <time
                            className="muted"
                            dateTime={new Date(node.lastSeen).toISOString()}
                          >
                            {new Date(node.lastSeen)
                              .toISOString()
                              .slice(11, 19)}{" "}
                            UTC
                          </time>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Activity for ${node.path}`}
                          onClick={() =>
                            void run(async () => {
                              const report = await api<
                                ReturnType<typeof topicActivity>
                              >(
                                `${root}/topics/activity?${new URLSearchParams({ path: node.path })}`
                              )
                              setActivity({ path: node.path, report })
                            })
                          }
                        >
                          Activity
                        </Button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
              {topology.nextAfter !== null && (
                <Button
                  variant="outline"
                  onClick={() =>
                    void showTopics(parent, topology.nextAfter ?? undefined)
                  }
                >
                  More topics
                </Button>
              )}
            </div>
          </aside>
        )}
        <div className="messages-pane pane" aria-label="Messages">
          <form
            className="form-stack live-panel"
            onSubmit={(event) => {
              event.preventDefault()
              void run(() => apply(query))
            }}
          >
            <div className="field-grid">
              <label>
                Topic filter
                <input
                  value={query.topic}
                  placeholder="All topics"
                  onChange={(event) =>
                    setQuery({ ...query, topic: event.target.value })
                  }
                />
              </label>
              <label>
                Search payloads
                <input
                  value={query.text}
                  maxLength={256}
                  onChange={(event) =>
                    setQuery({ ...query, text: event.target.value })
                  }
                />
              </label>
            </div>
            {historyOnly && (
              <details className="form-details">
                <summary>Structured and regex filters</summary>
                <label>
                  Payload regular expression
                  <input
                    value={query.regex}
                    maxLength={128}
                    onChange={(event) =>
                      setQuery({ ...query, regex: event.target.value })
                    }
                  />
                </label>
                <div className="field-grid">
                  <label>
                    JSON Pointer
                    <input
                      value={query.jsonPointer}
                      maxLength={1024}
                      placeholder="/temperature"
                      onChange={(event) =>
                        setQuery({ ...query, jsonPointer: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    JSON scalar literal
                    <input
                      value={query.jsonLiteral}
                      maxLength={256}
                      placeholder={'23, true, or "ready"'}
                      onChange={(event) =>
                        setQuery({ ...query, jsonLiteral: event.target.value })
                      }
                    />
                  </label>
                </div>
              </details>
            )}
            <div className="actions">
              <select
                aria-label="Message direction"
                value={query.direction}
                onChange={(event) =>
                  setQuery({ ...query, direction: event.target.value })
                }
              >
                <option value="">All directions</option>
                <option value="inbound">Inbound</option>
                <option value="outbound">Outbound</option>
              </select>
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={query.pinned}
                  onChange={(event) =>
                    setQuery({ ...query, pinned: event.target.checked })
                  }
                />{" "}
                Pinned only
              </label>
              <Button type="submit" variant="outline">
                Apply filters
              </Button>
              {historyOnly && (
                <a
                  className="text-link"
                  href={`/api${root}/export?${searchParams(activeQuery)}`}
                  download
                >
                  Download NDJSON
                </a>
              )}
            </div>
            {historyOnly && (
              <div className="actions">
                <select
                  aria-label="Saved searches"
                  value=""
                  onChange={(event) => {
                    const item = saved.find(
                      (entry) => entry.id === event.target.value
                    )
                    if (item)
                      void run(() =>
                        apply({
                          ...emptyQuery,
                          ...item.query,
                          pinned: item.query.pinned === "true",
                        })
                      )
                  }}
                >
                  <option value="">Saved searches</option>
                  {saved.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <input
                  name="search-name"
                  aria-label="Saved search name"
                  placeholder="Name this search"
                  maxLength={256}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={(event) => {
                    const form = event.currentTarget.form
                    if (!form) return
                    const name = new FormData(form).get("search-name")
                    void run(async () => {
                      const item = await api<SavedSearch>(root + "/searches", {
                        method: "POST",
                        body: JSON.stringify({
                          name,
                          query: Object.fromEntries(searchParams(query)),
                        }),
                      })
                      setSaved([...saved, item])
                      setFeedback("Search saved")
                    })
                  }}
                >
                  Save search
                </Button>
              </div>
            )}
          </form>
          {rows.records.length ? (
            <div className="table-scroll">
              <table className="data-table message-table">
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Topic</th>
                    <th scope="col">Direction</th>
                    <th scope="col">QoS</th>
                    <th scope="col">Bytes</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.records.map((record) => (
                    <tr
                      key={record.id}
                      data-selected={record.id === selected?.id}
                    >
                      <td className="mono">
                        {new Date(record.observedAt)
                          .toISOString()
                          .slice(11, 23)}
                      </td>
                      <td>
                        <button
                          className="message-select mono"
                          onClick={() => void inspect(record.id)}
                          aria-pressed={record.id === selected?.id}
                        >
                          {record.topic}
                        </button>
                      </td>
                      <td>{record.direction}</td>
                      <td>{record.qos}</td>
                      <td>{record.bytes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No matching messages">
              Messages appear after the broker delivers them.
            </Empty>
          )}
          {rows.nextBefore && (
            <div className="live-panel">
              <Button
                variant="outline"
                onClick={() => {
                  setPaused(true)
                  void run(() =>
                    refresh(activeQuery, rows.nextBefore ?? undefined)
                  )
                }}
              >
                Older messages
              </Button>
            </div>
          )}
        </div>
        <div className="payload-column">
          <aside className="inspector pane" aria-label="Payload inspector">
            <div className="pane-heading">
              <h2>Payload inspector</h2>
            </div>
            {selected ? (
              <div className="form-stack live-panel">
                <p className="mono">{selected.topic}</p>
                <div
                  className="glass-tabs"
                  role="group"
                  aria-label="Payload representations"
                >
                  {(["text", "hex", "base64"] as const).map((value) => (
                    <button
                      key={value}
                      onClick={() => setView(value)}
                      aria-pressed={view === value}
                      disabled={selected.payload[value] === null}
                    >
                      {value}
                    </button>
                  ))}
                </div>
                <div className="payload-panel">
                  <pre tabIndex={0} className="mono">
                    {currentPayload}
                  </pre>
                </div>
                <StructuredPayload
                  key={selected.id}
                  path={`${root}/history/${selected.id}`}
                  comparable={rows.records
                    .filter((row) => row.id !== selected.id)
                    .map((row) => ({
                      id: row.id,
                      label: `${row.topic} · ${new Date(row.observedAt).toISOString().slice(11, 23)}`,
                    }))}
                />
                {selected.payload.format === "json" && (
                  <PayloadSchema
                    key={selected.id}
                    profilePath={root}
                    messagePath={`${root}/history/${selected.id}`}
                  />
                )}
                {selected.payload.format === "json" && (
                  <form
                    className="form-stack"
                    onSubmit={(event) => {
                      event.preventDefault()
                      setExtraction(undefined)
                      void run(async () => {
                        const result = await api<{ value: string }>(
                          `${root}/history/${selected.id}/value?${new URLSearchParams(pointer.startsWith("$") ? { path: pointer } : { pointer })}`
                        )
                        setExtraction({
                          id: selected.id,
                          pointer,
                          value: result.value,
                        })
                      })
                    }}
                  >
                    <label>
                      JSON Pointer or JSONPath
                      <input
                        value={pointer}
                        onChange={(event) => setPointer(event.target.value)}
                        placeholder="/sensor/value or $.sensor.value"
                        maxLength={4096}
                      />
                    </label>
                    <Button variant="outline" type="submit">
                      Extract JSON value
                    </Button>
                    {extracted !== undefined && (
                      <div className="payload-panel">
                        <pre className="mono">{extracted}</pre>
                      </div>
                    )}
                  </form>
                )}
                <div className="actions">
                  <Button
                    variant="outline"
                    onClick={() =>
                      void run(async () => {
                        await navigator.clipboard.writeText(selected.topic)
                        setFeedback("Copied topic")
                      })
                    }
                  >
                    Copy topic
                  </Button>
                  <a
                    className="text-link"
                    href={`/api${root}/history/${selected.id}/raw`}
                    download
                  >
                    Raw bytes
                  </a>
                  <Button
                    variant="outline"
                    disabled={currentPayload == null}
                    onClick={() =>
                      void run(async () => {
                        const selection = window.getSelection()?.toString()
                        await navigator.clipboard.writeText(
                          selection || extracted || currentPayload || ""
                        )
                        setFeedback("Copied payload")
                      })
                    }
                  >
                    Copy
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      void run(async () => {
                        await api(`${root}/history/${selected.id}/pin`, {
                          method: selected.pinned ? "DELETE" : "PUT",
                        })
                        setSelected({
                          ...selected,
                          pinned: Number(!selected.pinned),
                        })
                        await refresh()
                      })
                    }
                  >
                    {selected.pinned ? "Unpin" : "Pin"}
                  </Button>
                  {payload && (
                    <Composer
                      key={selected.id}
                      profileId={profile.id}
                      connected={connected}
                      initial={payload}
                      replayObservedAt={selected.observedAt}
                      savedTemplates={templates}
                      onPublished={() => void run(() => refresh())}
                    />
                  )}
                </div>
              </div>
            ) : (
              <Empty title="Select a message">
                Payload and delivery metadata appear here.
              </Empty>
            )}
          </aside>
        </div>
      </div>
    </section>
  )
}
