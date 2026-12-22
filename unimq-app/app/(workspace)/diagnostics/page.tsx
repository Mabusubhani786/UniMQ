import { connection } from "next/server"
import { connectionStatus } from "@/server/workbench/broker"
import { redactedDiagnostics } from "@/server/workbench/diagnostics"
import { listProfiles, withDatabase } from "@/server/workbench/profiles"
import { Empty, ScreenHeader, Status } from "@/components/workbench/ui"

export const metadata = { title: "Diagnostics | UniMQ" }

export default async function Page() {
  await connection()
  const profiles = listProfiles()
  const report = redactedDiagnostics()
  const incidents = withDatabase(
    (db) =>
      db
        .prepare(
          `SELECT p.display_name AS name,g.state,g.reason_code AS reason,g.started_at_ms AS time
    FROM connection_generations g JOIN broker_profiles p USING(profile_id) ORDER BY g.started_at_ms DESC LIMIT 50`
        )
        .all() as {
        name: string
        state: string
        reason: string | null
        time: number
      }[],
    true
  )
  return (
    <section className="page-content">
      <ScreenHeader
        title="Diagnostics"
        scope="Connections and capture health"
      />
      <details className="glass-card live-panel">
        <summary>Redacted diagnostic report</summary>
        <p className="muted">
          Connection events and known capture gaps from the last seven days.
        </p>
        <div className="payload-panel">
          <pre className="mono" tabIndex={0}>
            {JSON.stringify(report, null, 2)}
          </pre>
        </div>
        <a
          href="/api/diagnostics/report?download=true"
          download
          className="text-link"
        >
          Download report
        </a>
      </details>
      {profiles.length > 0 && (
        <ul className="glass-card plain-list live-panel">
          {profiles.map((p) => {
            const current = connectionStatus(p.id)
            return (
              <li key={p.id}>
                <strong>{p.name}</strong>{" "}
                <Status
                  tone={current.state === "connected" ? "good" : "neutral"}
                >
                  {current.state}
                </Status>
                <span className="muted">
                  {current.captureFailures} capture failures in the current
                  session
                </span>
                <span className="muted">
                  Last minute · {current.lastMinute.received} received ·{" "}
                  {current.lastMinute.sent} sends completed ·{" "}
                  {current.lastMinute.bytes} payload bytes
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {incidents.length ? (
        <div className="table-surface table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Broker</th>
                <th scope="col">State</th>
                <th scope="col">Reason</th>
                <th scope="col">Started</th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((row, i) => (
                <tr key={i}>
                  <td>{row.name}</td>
                  <td>{row.state}</td>
                  <td>{row.reason ?? "—"}</td>
                  <td>{new Date(row.time).toISOString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No connection events">
          A broker connection attempt will appear here.
        </Empty>
      )}
    </section>
  )
}
