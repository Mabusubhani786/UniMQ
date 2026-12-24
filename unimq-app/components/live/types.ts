import type { listProfiles } from "@/server/workbench/profiles"
import type { connectionStatus } from "@/server/workbench/broker"
import type { z } from "zod"
import type { publication } from "@/server/workbench/input"

export type Profile = ReturnType<typeof listProfiles>[number] & {
  connection: ReturnType<typeof connectionStatus>
}
export interface Template {
  id: string
  name: string
}

export interface Draft {
  properties?: z.infer<typeof publication>["properties"]
  topic: string
  payload: string
  encoding: "utf8" | "json" | "xml" | "hex" | "base64"
  qos: 0 | 1 | 2
  retain: boolean
}
