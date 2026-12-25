import "server-only"

import { isVercelDeployment } from "@/lib/deployment"

export const runtime = "nodejs"

async function handle(request: Request) {
  if (isVercelDeployment()) {
    return Response.json(
      { error: "The workbench API is available on the local UniMQ server." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    )
  }
  const { default: app } = await import("@/server/api")
  return app.fetch(request)
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE }
