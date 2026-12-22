import type { listProfiles } from "@/server/workbench/profiles"
import type { connectionStatus } from "@/server/workbench/broker"
import type {
  history,
  inspectPayload,
  message,
  topics,
} from "@/server/workbench/history"

export type Profile = ReturnType<typeof listProfiles>[number] & {
  connection: ReturnType<typeof connectionStatus>
}
export type History = ReturnType<typeof history>
export type Message = Omit<ReturnType<typeof message>, "payload"> & {
  payload: ReturnType<typeof inspectPayload>
}
export type Topics = ReturnType<typeof topics>

export interface Subscription {
  id: string
  filter: string
  qos: number
  desired: number
  state: string
  grantedQos: number | null
}

export interface Template {
  id: string
  name: string
}

export interface Draft {
  properties?: Message["properties"]
  topic: string
  payload: string
  encoding: "utf8" | "json" | "hex" | "base64"
  qos: 0 | 1 | 2
  retain: boolean
}
