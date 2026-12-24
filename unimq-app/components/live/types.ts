import type { listProfiles } from "@/server/workbench/profiles"
import type { connectionStatus } from "@/server/workbench/broker"

export type Profile = ReturnType<typeof listProfiles>[number] & {
  connection: ReturnType<typeof connectionStatus>
}
export interface Draft {
  topic: string
  payload: string
  encoding: "utf8" | "json" | "xml" | "hex" | "base64"
  qos: 0 | 1 | 2
  retain: boolean
}
