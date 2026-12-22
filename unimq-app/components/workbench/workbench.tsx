"use client"

import { Tabs } from "@base-ui/react/tabs"
import {
  ArrowDownLeft,
  ArrowUpRight,
  CirclePlus,
  Copy,
  FileSearch,
  Folder,
  ListFilter,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Send,
  Star,
} from "lucide-react"
import { useState, type ReactElement } from "react"
import { Button } from "@/components/ui/button"
import { messages, topics, type Message } from "./preview-data"
import { Empty, GlassDialog, MetadataPreview, Status } from "./ui"

export function MessageTable({
  records,
  selected,
  onSelect,
  pinned,
}: {
  records: Message[]
  selected: number | undefined
  onSelect: (message: Message) => void
  pinned?: Set<number>
}) {
  if (!records.length)
    return (
      <Empty title="No matching messages">
        Change the filters to see more preview messages.
      </Empty>
    )
  return (
    <div className="table-scroll">
      <table className="data-table message-table">
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">Topic</th>
            <th scope="col">Direction</th>
            <th scope="col">QoS</th>
            <th scope="col">Retain</th>
            <th scope="col">Bytes</th>
          </tr>
        </thead>
        <tbody>
          {records.map((message) => {
            const Direction =
              message.direction === "Inbound" ? ArrowDownLeft : ArrowUpRight
            return (
              <tr
                key={message.id}
                data-selected={selected === message.id}
                onClick={() => onSelect(message)}
              >
                <td className="mono muted">{message.time}</td>
                <td>
                  <button
                    type="button"
                    className="message-select mono"
                    aria-pressed={selected === message.id}
                    aria-label={`Inspect ${message.topic} at ${message.time}`}
                    onClick={(event) => {
                      event.stopPropagation()
                      onSelect(message)
                    }}
                  >
                    {pinned?.has(message.id) && <Star aria-hidden="true" />}
                    {message.topic}
                  </button>
                </td>
                <td>
                  <span className="direction">
                    <Direction aria-hidden="true" />
                    {message.direction === "Inbound" ? "IN" : "OUT"}
                  </span>
                </td>
                <td className="mono">{message.qos}</td>
                <td className="mono muted">
                  {message.retained ? "Yes" : "No"}
                </td>
                <td className="mono muted">{message.bytes}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function PublishDialog({
  topic,
  payload = "",
  trigger,
}: {
  topic: string
  payload?: string
  trigger: ReactElement
}) {
  return (
    <GlassDialog
      title={payload ? "Review replay draft" : "Publish message"}
      description="Factory broker · Preview workspace"
      sheet
      trigger={trigger}
    >
      <form className="form-stack" onSubmit={(event) => event.preventDefault()}>
        <label>
          Topic
          <input
            name="topic"
            defaultValue={topic}
            placeholder="factory/line-1/temperature"
          />
        </label>
        <div className="field-grid">
          <label>
            QoS
            <select name="qos" defaultValue="1">
              <option>0</option>
              <option>1</option>
              <option>2</option>
            </select>
          </label>
          <label>
            Format
            <select name="format">
              <option>JSON</option>
              <option>Text</option>
            </select>
          </label>
        </div>
        <label>
          Payload
          <textarea
            className="mono"
            rows={9}
            name="payload"
            defaultValue={payload}
          />
        </label>
        <label className="checkbox-field">
          <input type="checkbox" name="retain" /> Retain message
        </label>
        <div className="notice">
          This draft is available for review. Publishing requires an MQTT
          connection.
        </div>
        <div className="actions">
          <Button disabled>
            <Send data-icon="inline-start" />
            Publish
          </Button>
        </div>
      </form>
    </GlassDialog>
  )
}

export function Inspector({
  message,
  pinned,
  onPin,
}: {
  message?: Message
  pinned?: boolean
  onPin?: () => void
}) {
  const [feedback, setFeedback] = useState("")
  const [format, setFormat] = useState("structured")
  if (!message)
    return (
      <aside className="inspector pane">
        <div className="pane-heading">
          <h2>Payload inspector</h2>
        </div>
        <Empty title="Select a message">
          Payload and delivery metadata appear here.
        </Empty>
      </aside>
    )
  const raw = message.payload
  const representations = {
    structured: JSON.stringify(JSON.parse(raw), null, 2),
    raw,
    hex: Array.from(new TextEncoder().encode(raw), (value) =>
      value.toString(16).padStart(2, "0")
    ).join(" "),
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        representations[format as keyof typeof representations]
      )
      setFeedback("Copied payload")
    } catch {
      setFeedback("Clipboard unavailable")
    }
  }
  return (
    <aside className="inspector pane" aria-label="Payload inspector">
      <div className="pane-heading">
        <h2>Payload inspector</h2>
        <span className="mono muted">{message.bytes} B</span>
      </div>
      <dl className="inspector-meta">
        <div>
          <dt>Topic</dt>
          <dd className="mono">{message.topic}</dd>
        </div>
        <div>
          <dt>Observed</dt>
          <dd className="mono">{message.time}</dd>
        </div>
        <div>
          <dt>Delivery</dt>
          <dd>
            {message.direction} · QoS {message.qos}
          </dd>
        </div>
      </dl>
      <Tabs.Root
        value={format}
        onValueChange={setFormat}
        className="inspector-tabs"
      >
        <Tabs.List className="glass-tabs" aria-label="Payload format">
          <Tabs.Tab value="structured">Structured</Tabs.Tab>
          <Tabs.Tab value="raw">Raw</Tabs.Tab>
          <Tabs.Tab value="hex">HEX</Tabs.Tab>
        </Tabs.List>
        {Object.entries(representations).map(([key, text]) => (
          <Tabs.Panel className="payload-panel" value={key} key={key}>
            <pre className="mono" tabIndex={0}>
              {text}
            </pre>
          </Tabs.Panel>
        ))}
      </Tabs.Root>
      <div className="inspector-actions">
        <span className="muted" role="status">
          {feedback}
        </span>
        <div className="actions">
          {onPin && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={pinned ? "Unpin message" : "Pin message"}
              aria-pressed={pinned}
              onClick={onPin}
            >
              <Star />
            </Button>
          )}
          <Button variant="outline" onClick={copy}>
            <Copy data-icon="inline-start" />
            Copy
          </Button>
          <PublishDialog
            topic={message.topic}
            payload={raw}
            trigger={
              <Button variant="outline">
                <RotateCcw data-icon="inline-start" />
                Replay
              </Button>
            }
          />
        </div>
      </div>
    </aside>
  )
}

function Subscriptions() {
  const [filters, setFilters] = useState(["factory/line-1/#"])
  const [filter, setFilter] = useState("")
  const [error, setError] = useState("")
  return (
    <GlassDialog
      title="Manage subscriptions"
      description="Factory broker · Preview filters"
      sheet
      trigger={
        <Button variant="outline">
          <CirclePlus data-icon="inline-start" />
          Subscribe
        </Button>
      }
    >
      <form
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault()
          const levels = filter.split("/")
          const invalid =
            !filter ||
            levels.some(
              (level, index) =>
                (level.includes("+") && level !== "+") ||
                (level.includes("#") &&
                  (level !== "#" || index !== levels.length - 1))
            )
          if (invalid) {
            setError("Use + as a complete level and # as the last level.")
            return
          }
          if (filters.includes(filter)) {
            setError("This filter is already in the preview list.")
            return
          }
          setFilters([...filters, filter])
          setFilter("")
          setError("")
        }}
      >
        <label>
          Topic filter
          <input
            className="mono"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              setError("")
            }}
            placeholder="factory/line-1/+"
            aria-invalid={!!error}
            aria-describedby={error ? "filter-error" : undefined}
          />
        </label>
        <label>
          QoS
          <select defaultValue="1">
            <option>0</option>
            <option>1</option>
            <option>2</option>
          </select>
        </label>
        {error && (
          <p role="alert" id="filter-error">
            {error}
          </p>
        )}
        <Button type="submit">Add preview filter</Button>
      </form>
      <h3 className="section-title">Preview filters</h3>
      <ul className="plain-list">
        {filters.map((item) => (
          <li key={item}>
            <code>{item}</code>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setFilters(filters.filter((value) => value !== item))
              }
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
    </GlassDialog>
  )
}

export function Workbench() {
  const [filter, setFilter] = useState("")
  const [topic, setTopic] = useState<string | null>(null)
  const [selected, setSelected] = useState<Message | undefined>(messages[0])
  const [paused, setPaused] = useState(false)
  const [mobilePane, setMobilePane] = useState("messages")
  const chooseTopic = (next: string | null) => {
    setTopic(next)
    setSelected(
      messages.find((message) => !next || message.topic === next) ?? messages[0]
    )
    setMobilePane("messages")
  }
  const pickMessage = (message: Message) => {
    setSelected(message)
    setMobilePane("payload")
  }
  const shownTopics = topics.filter((value) =>
    value.toLowerCase().includes(filter.toLowerCase())
  )
  const activeScope = topic ?? "All topics"
  return (
    <div className="workbench-frame">
      <div className="mobile-workbench-tabs">
        <div role="group" aria-label="Workbench views" className="glass-tabs">
          {["Topics", "Messages", "Payload"].map((label) => {
            const view = label.toLowerCase()
            return (
              <button
                key={view}
                type="button"
                aria-pressed={mobilePane === view}
                aria-controls={view + "-pane"}
                onClick={() => setMobilePane(view)}
              >
                {label}
              </button>
            )
          })}
        </div>
      </div>
      <div className="workbench" data-mobile-pane={mobilePane}>
        <aside id="topics-pane" className="topic-pane pane" aria-label="Topics">
          <div className="pane-heading">
            <h2>Topics</h2>
            <span className="muted">{shownTopics.length} visible</span>
          </div>
          <div className="topic-tools">
            <label className="search-field">
              <ListFilter aria-hidden="true" />
              <input
                aria-label="Filter topics"
                placeholder="Filter topics"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
            </label>
          </div>
          <div className="topic-group">
            <h3>Favorites</h3>
            <button
              type="button"
              className="topic-button favorite"
              onClick={() => chooseTopic(topics[0])}
            >
              <Star aria-hidden="true" />
              temperature
            </button>
          </div>
          <div className="topic-group">
            <button
              type="button"
              className="topic-button"
              aria-pressed={!topic}
              onClick={() => chooseTopic(null)}
            >
              <Folder aria-hidden="true" />
              All topics
            </button>
            {["line-1", "line-2"].map((line) => {
              const branch = shownTopics.filter((value) =>
                value.includes(`/${line}/`)
              )
              return (
                branch.length > 0 && (
                  <details key={line} open className="topic-branch">
                    <summary>
                      <Folder aria-hidden="true" />
                      <span className="mono">{line}</span>
                    </summary>
                    <ul>
                      {branch.map((value) => (
                        <li key={value}>
                          <button
                            type="button"
                            className="topic-button"
                            aria-pressed={topic === value}
                            onClick={() => chooseTopic(value)}
                          >
                            <Radio aria-hidden="true" />
                            <span className="mono">
                              {value.split("/").at(-1)}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </details>
                )
              )
            })}
            {!shownTopics.length && <p className="muted">No matching topics</p>}
          </div>
        </aside>
        <section
          id="messages-pane"
          className="messages-pane pane"
          aria-label="Messages"
        >
          <header className="workbench-heading">
            <div className="heading-context">
              <h1>Workbench</h1>
              <span className="scope-label mono">{activeScope}</span>
              {topic && (
                <MetadataPreview
                  title="Topic details"
                  details={[
                    ["Path", topic],
                    ["Last observed", selected?.time ?? "Unavailable"],
                    [
                      "Preview messages",
                      String(messages.filter((m) => m.topic === topic).length),
                    ],
                  ]}
                />
              )}
            </div>
            <div className="actions">
              <Subscriptions />
              <Button
                variant="outline"
                aria-pressed={paused}
                onClick={() => setPaused(!paused)}
              >
                {paused ? (
                  <Play data-icon="inline-start" />
                ) : (
                  <Pause data-icon="inline-start" />
                )}
                {paused ? "Resume display" : "Pause display"}
              </Button>
              <PublishDialog
                topic={topic ?? ""}
                trigger={
                  <Button>
                    <Send data-icon="inline-start" />
                    Publish
                  </Button>
                }
              />
            </div>
          </header>
          <div className="laptop-inspector-trigger">
            <GlassDialog
              title="Payload inspector"
              description={selected?.topic ?? "Select a message"}
              sheet
              trigger={
                <Button variant="outline">
                  <FileSearch data-icon="inline-start" />
                  Inspect selected message
                </Button>
              }
            >
              <Inspector message={selected} />
            </GlassDialog>
          </div>
          {paused && (
            <div role="status" className="pause-notice">
              <Status tone="pending">Display paused</Status>
            </div>
          )}
          <MessageTable
            records={messages.filter(
              (message) => !topic || message.topic === topic
            )}
            selected={selected?.id}
            onSelect={pickMessage}
          />
        </section>
        <div id="payload-pane" className="payload-column">
          <Inspector message={selected} />
        </div>
      </div>
    </div>
  )
}
