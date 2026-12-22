import Link from "next/link"
import { connection } from "next/server"
import { ScreenHeader, Empty } from "@/components/workbench/ui"
import { listProfiles } from "@/server/workbench/profiles"

export default async function Page() {
  await connection()
  const profiles = listProfiles()
  return (
    <section className="page-content">
      <ScreenHeader title="Workbench" scope="Select an MQTT broker" />
      {profiles.length ? (
        <ul className="glass-card plain-list live-panel">
          {profiles.map((p) => (
            <li key={p.id}>
              <Link className="text-link" href={`/workbench/${p.id}`}>
                {p.name}
              </Link>
              <span className="mono muted">
                {p.host}:{p.port}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No broker profiles">
          <Link className="text-link" href="/connections">
            Create a connection profile
          </Link>
        </Empty>
      )}
    </section>
  )
}
