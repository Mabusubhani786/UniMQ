"use client"

import { Download, Plus, Search, Settings2 } from "lucide-react"
import { useTheme } from "next-themes"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  brokers,
  downloadSnapshot,
  events,
  messages,
  type Message,
} from "./preview-data"
import { Empty, GlassDialog, MetadataPreview, ScreenHeader, Status } from "./ui"
import { Inspector, MessageTable } from "./workbench"

export function Connections() {
  const [query, setQuery] = useState("")
  const shown = brokers.filter((broker) =>
    [broker.name, broker.host]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase())
  )
  return (
    <section className="page-content">
      <ScreenHeader title="Connections" scope="Broker profiles">
        <GlassDialog
          title="New connection"
          description="Preview a broker profile before connecting."
          sheet
          trigger={
            <Button>
              <Plus data-icon="inline-start" />
              New connection
            </Button>
          }
        >
          <form className="form-stack">
            <label>
              Profile name
              <input placeholder="Factory broker" />
            </label>
            <label>
              Host
              <input className="mono" placeholder="mqtt.example.test" />
            </label>
            <div className="field-grid">
              <label>
                Port
                <input type="number" min={1} max={65535} defaultValue={8883} />
              </label>
              <label>
                Protocol
                <select>
                  <option>MQTT 5.0</option>
                  <option>MQTT 3.1.1</option>
                </select>
              </label>
            </div>
            <label>
              Transport
              <select>
                <option>TLS</option>
                <option>WSS</option>
                <option>TCP</option>
                <option>WS</option>
              </select>
            </label>
            <details className="form-details">
              <summary>Authentication and TLS</summary>
              <div className="form-stack">
                <label>
                  Username
                  <input autoComplete="off" />
                </label>
                <label>
                  Password
                  <input type="password" autoComplete="new-password" />
                </label>
                <label>
                  Trust source
                  <select>
                    <option>System trust</option>
                    <option>Custom CA · Desktop</option>
                  </select>
                </label>
              </div>
            </details>
            <p className="notice">
              Profiles and broker connections are unavailable in preview mode.
            </p>
            <div className="actions">
              <Button disabled type="button">
                Save & Connect
              </Button>
            </div>
          </form>
        </GlassDialog>
      </ScreenHeader>
      <div className="glass-card broker-summary">
        <div className="summary-copy">
          <span>Workspace</span>
          <strong>Factory Lab</strong>
        </div>
        <div className="summary-copy">
          <span>Preview profiles</span>
          <strong>{brokers.length}</strong>
        </div>
        <MetadataPreview
          title="Factory Lab"
          details={[
            ["Profiles", String(brokers.length)],
            ["Primary broker", brokers[0].name],
            ["Transport", brokers[0].transport],
          ]}
        />
      </div>
      <div className="list-toolbar">
        <label className="search-field">
          <Search aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter profiles"
            aria-label="Filter profiles"
          />
        </label>
      </div>
      {shown.length ? (
        <div className="table-surface table-scroll">
          <table className="data-table responsive-table">
            <thead>
              <tr>
                <th>Name</th>
                <th data-optional>Endpoint</th>
                <th data-optional>Protocol / transport</th>
                <th>Sample state</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((broker) => (
                <tr key={broker.name}>
                  <td>
                    <strong>{broker.name}</strong>
                  </td>
                  <td className="mono muted" data-optional>
                    {broker.host}:{broker.port}
                  </td>
                  <td data-optional>
                    {broker.protocol} / {broker.transport}
                  </td>
                  <td>
                    <Status
                      tone={
                        broker.status === "Connected"
                          ? "good"
                          : broker.status === "Reconnecting"
                            ? "pending"
                            : "neutral"
                      }
                    >
                      {broker.status}
                    </Status>
                  </td>
                  <td>
                    <MetadataPreview
                      title={broker.name}
                      details={[
                        ["Endpoint", `${broker.host}:${broker.port}`],
                        ["Protocol", broker.protocol],
                        ["Transport", broker.transport],
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No matching profiles">
          Clear the filter or try another name.
        </Empty>
      )}
    </section>
  )
}

export function History() {
  const [query, setQuery] = useState("")
  const [direction, setDirection] = useState("")
  const [pinned, setPinned] = useState<Set<number>>(new Set())
  const [selected, setSelected] = useState<Message | undefined>(messages[0])
  const [showPinned, setShowPinned] = useState(false)
  const normalizedQuery = query.trim().toLowerCase()
  const records = messages.filter(
    (message) =>
      (!showPinned || pinned.has(message.id)) &&
      (!direction || message.direction === direction) &&
      (!normalizedQuery ||
        `${message.topic} ${message.payload}`
          .toLowerCase()
          .includes(normalizedQuery))
  )
  const current = records.find((record) => record.id === selected?.id)
  const selectedId = current?.id
  return (
    <section className="history-screen">
      <div className="page-content history-content">
        <ScreenHeader
          title="History & Search"
          scope="Factory broker · Session preview"
        >
          <Button
            variant="outline"
            disabled={!records.length}
            onClick={() => downloadSnapshot(records, "ndjson")}
          >
            <Download data-icon="inline-start" />
            Export results
          </Button>
        </ScreenHeader>
        <div className="glass-chrome list-toolbar history-filters">
          <label className="search-field">
            <Search aria-hidden="true" />
            <input
              placeholder="Search topics and payloads"
              aria-label="Search topics and payloads"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <select
            aria-label="Message direction"
            value={direction}
            onChange={(event) => setDirection(event.target.value)}
          >
            <option value="">All directions</option>
            <option>Inbound</option>
            <option>Outbound</option>
          </select>
          <Button
            variant="outline"
            aria-pressed={showPinned}
            onClick={() => setShowPinned(!showPinned)}
          >
            Pinned only
          </Button>
        </div>
        <p className="results-count muted" role="status">
          {records.length} of {messages.length} preview messages
        </p>
        <div className="table-surface">
          <MessageTable
            records={records}
            selected={selectedId}
            onSelect={setSelected}
            pinned={pinned}
          />
        </div>
      </div>
      <Inspector
        message={current}
        pinned={selectedId !== undefined && pinned.has(selectedId)}
        onPin={
          selectedId === undefined
            ? undefined
            : () =>
                setPinned((previous) => {
                  const next = new Set(previous)
                  if (next.has(selectedId)) next.delete(selectedId)
                  else next.add(selectedId)
                  return next
                })
        }
      />
    </section>
  )
}

export function Exports() {
  const [format, setFormat] = useState<"ndjson" | "json">("ndjson")
  return (
    <section className="page-content">
      <ScreenHeader title="Exports" scope="Factory broker · Snapshot downloads">
        <GlassDialog
          title="New export"
          description="Download a snapshot of the preview messages."
          trigger={
            <Button>
              <Plus data-icon="inline-start" />
              New export
            </Button>
          }
        >
          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault()
              downloadSnapshot(messages, format)
            }}
          >
            <dl className="metadata export-metadata">
              <div>
                <dt>Source</dt>
                <dd>Factory broker</dd>
              </div>
              <div>
                <dt>Scope</dt>
                <dd>{messages.length} preview messages</dd>
              </div>
            </dl>
            <label>
              Format
              <select
                value={format}
                onChange={(event) =>
                  setFormat(event.target.value === "json" ? "json" : "ndjson")
                }
              >
                <option value="ndjson">NDJSON</option>
                <option value="json">JSON</option>
              </select>
            </label>
            <p className="notice">
              Live file streaming requires the desktop runtime.
            </p>
            <div className="actions">
              <Button type="submit">
                <Download data-icon="inline-start" />
                Download snapshot
              </Button>
            </div>
          </form>
        </GlassDialog>
      </ScreenHeader>
      <div className="table-surface table-scroll">
        <table className="data-table responsive-table">
          <thead>
            <tr>
              <th>Export</th>
              <th data-optional>Format</th>
              <th data-optional>Records</th>
              <th>Sample state</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="mono">factory-telemetry.ndjson</td>
              <td data-optional>NDJSON</td>
              <td className="mono" data-optional>
                128
              </td>
              <td>
                <Status tone="alert">Interrupted</Status>
              </td>
            </tr>
            <tr>
              <td className="mono">line-1-snapshot.json</td>
              <td data-optional>JSON</td>
              <td className="mono" data-optional>
                24
              </td>
              <td>
                <Status tone="good">Completed</Status>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="notice export-notice">
        <strong>Interrupted stream example</strong>
        <p>Disk full · Export stopped. Existing output is retained.</p>
      </div>
    </section>
  )
}

const throughput = [4, 6, 5, 8, 6, 10, 7, 9, 4, null, null, 6, 9, 12, 10, 12]
export function Diagnostics() {
  const [level, setLevel] = useState("")
  const visible = events.filter((event) => !level || event.level === level)
  return (
    <section className="page-content">
      <ScreenHeader
        title="Diagnostics"
        scope="Sample connection and capture health"
      />
      <div className="metric-grid">
        {[
          ["Observed traffic", "12 msg/s"],
          ["Transport", "TLS"],
          ["Reconnect attempts", "1"],
        ].map(([label, value]) => (
          <div className="glass-card metric" key={label}>
            <span className="muted">{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <section className="chart-surface">
        <div className="pane-heading">
          <h2>Observed throughput</h2>
          <span className="muted">Sample · messages/s</span>
        </div>
        <div className="chart-bars" aria-hidden="true">
          {throughput.map((value, index) => (
            <div
              key={index}
              data-gap={value === null}
              style={
                {
                  "--sample-height": `${((value ?? 0) / 12) * 100}%`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
        <p className="muted chart-label">
          14:21–14:22 UTC · Peak 12 messages/s · Capture gap
        </p>
        <details className="chart-data">
          <summary>Throughput values</summary>
          <p>
            {throughput.map((value) => value ?? "unavailable").join(", ")}{" "}
            messages/s
          </p>
        </details>
      </section>
      <div className="list-toolbar">
        <h2>Redacted events</h2>
        <select
          value={level}
          aria-label="Filter event severity"
          onChange={(event) => setLevel(event.target.value)}
        >
          <option value="">All severities</option>
          <option>Info</option>
          <option>Warning</option>
          <option>Error</option>
        </select>
      </div>
      <div className="table-surface table-scroll">
        <table className="data-table responsive-table">
          <thead>
            <tr>
              <th data-optional>Time</th>
              <th>Severity</th>
              <th data-optional>Source</th>
              <th>Event</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((event) => (
              <tr key={event.time}>
                <td className="mono" data-optional>
                  {event.time}
                </td>
                <td>
                  <Status
                    tone={
                      event.level === "Error"
                        ? "alert"
                        : event.level === "Warning"
                          ? "pending"
                          : "neutral"
                    }
                  >
                    {event.level}
                  </Status>
                </td>
                <td data-optional>{event.source}</td>
                <td>{event.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function Settings() {
  const { theme, setTheme } = useTheme()
  return (
    <section className="page-content settings-page">
      <ScreenHeader title="Settings" scope="Workspace and appearance" />
      <div className="glass-card broker-summary">
        <div className="summary-copy">
          <span>Current workspace</span>
          <strong>Factory Lab</strong>
        </div>
        <div className="summary-copy">
          <span>History mode</span>
          <strong>Session preview</strong>
        </div>
      </div>
      <section className="setting-group">
        <h2>
          <Settings2 aria-hidden="true" />
          Appearance
        </h2>
        <label>
          Theme
          <select
            value={theme ?? "system"}
            onChange={(event) => setTheme(event.target.value)}
          >
            <option value="system">System</option>
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </label>
      </section>
      <section className="setting-group">
        <h2>Keyboard shortcuts</h2>
        <dl className="metadata">
          <div>
            <dt>Toggle theme</dt>
            <dd>
              <kbd>D</kbd>
            </dd>
          </div>
          <div>
            <dt>Dismiss dialog</dt>
            <dd>
              <kbd>Esc</kbd>
            </dd>
          </div>
        </dl>
      </section>
      <section className="setting-group">
        <h2>Local storage</h2>
        <p className="muted">
          Preview messages and drafts are temporary. Persistent history and the
          credential vault require the desktop runtime.
        </p>
      </section>
    </section>
  )
}
