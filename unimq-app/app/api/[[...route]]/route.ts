import "server-only"

import app from "@/server/api"

export const runtime = "nodejs"

export function GET(request: Request) {
  return app.fetch(request)
}
