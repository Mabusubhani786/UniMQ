import Link from "next/link"
import { connection } from "next/server"
import { Empty, ScreenHeader } from "@/components/workbench/ui"
import { listProfiles } from "@/server/workbench/profiles"

export const metadata = { title: "History & Search | UniMQ" }

export default async function Page() {
  await connection()
  const profiles = listProfiles()
  return (
    <section className="page-content">
      <ScreenHeader
        title="History & Search"
        scope="Retained messages by broker"
      />
      {profiles.length ? (
        <ul className="glass-card plain-list live-panel">
          {profiles.map((profile) => (
            <li key={profile.id}>
              <Link className="text-link" href={`/history/${profile.id}`}>
                {profile.name}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No broker profiles">
          <Link href="/connections" className="text-link">
            Add a broker profile
          </Link>
        </Empty>
      )}
    </section>
  )
}
