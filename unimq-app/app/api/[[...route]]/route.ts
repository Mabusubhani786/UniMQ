import "server-only"

import app from "@/server/api"

export const runtime = "nodejs"

function handle(request: Request) {
  return app.fetch(request)
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE }
