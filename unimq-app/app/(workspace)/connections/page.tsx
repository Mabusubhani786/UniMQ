import Link from "next/link"
import { connection } from "next/server"
import { Button } from "@/components/ui/button"
import { ImportProfile, ProfileForm } from "@/components/live/profiles"
import { Empty, GlassDialog, ScreenHeader } from "@/components/workbench/ui"
import { listProfiles } from "@/server/workbench/profiles"

export const metadata = { title: "Connections | UniMQ" }

export default async function Page() {
  await connection()
  const profiles = listProfiles()
  return (
    <section className="page-content">
      <ScreenHeader title="Connections" scope="Broker profiles">
        <ImportProfile />
        <GlassDialog
          title="New connection"
          description="Save an MQTT broker profile."
          sheet
          trigger={<Button>New connection</Button>}
        >
          <ProfileForm />
        </GlassDialog>
      </ScreenHeader>
      {profiles.length ? (
        <div className="table-surface table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Profile</th>
                <th scope="col">Endpoint</th>
                <th scope="col">Transport</th>
                <th scope="col">Protocol</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link className="text-link" href={`/connections/${p.id}`}>
                      {p.name}
                    </Link>
                  </td>
                  <td className="mono">
                    {p.host}:{p.port}
                  </td>
                  <td>{p.transport.toUpperCase()}</td>
                  <td>{p.protocol}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No saved broker profiles">
          Add a profile to open a connection.
        </Empty>
      )}
    </section>
  )
}
