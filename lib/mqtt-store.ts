import { create } from "zustand"
import type { MqttClient, IClientOptions } from "mqtt"
import mqtt from "mqtt"

export type ConnectionStatus = "disconnected" | "connecting" | "connected" | "error"

export interface ConnectionProfile {
  id: string
  name: string
  host: string
  port: number
  protocol: "mqtt" | "mqtts" | "ws" | "wss"
  mqttVersion: "3.1.1" | "5.0"
  username?: string
  password?: string
  clientId: string
  keepAlive: number
  cleanSession: boolean
  autoReconnect: boolean
  reconnectInterval: number
}

export interface TopicNode {
  id: string
  label: string
  count: number
  heat: "none" | "low" | "medium" | "high"
  children: Map<string, TopicNode>
  lastMessage?: MqttMessage
}

export interface MqttMessage {
  id: string
  timestamp: string
  topic: string
  payload: string
  qos: 0 | 1 | 2
  retained: boolean
  size: number
}

interface MqttState {
  profiles: ConnectionProfile[]
  activeProfileId: string | null
  status: ConnectionStatus
  client: MqttClient | null
  error: string | null

  messages: MqttMessage[]
  maxMessages: number

  topicTree: Map<string, TopicNode>

  activeSubscriptions: Set<string>

  messagesPerSecond: number
  totalMessages: number

  addProfile: (profile: ConnectionProfile) => void
  removeProfile: (id: string) => void
  updateProfile: (id: string, updates: Partial<ConnectionProfile>) => void
  connect: (profileId: string) => void
  disconnect: () => void
  subscribe: (topic: string) => void
  unsubscribe: (topic: string) => void
  publish: (topic: string, payload: string, qos: 0 | 1 | 2, retain: boolean) => void
  clearMessages: () => void
}

function buildTopicTree(messages: MqttMessage[]): Map<string, TopicNode> {
  const root = new Map<string, TopicNode>()

  for (const msg of messages) {
    const parts = msg.topic.split("/")
    let current = root

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      const id = parts.slice(0, i + 1).join("/")

      if (!current.has(part)) {
        current.set(part, {
          id,
          label: part,
          count: 0,
          heat: "none",
          children: new Map(),
        })
      }

      const node = current.get(part)!
      node.count++
      node.lastMessage = msg

      if (node.count > 100) node.heat = "high"
      else if (node.count > 20) node.heat = "medium"
      else if (node.count > 0) node.heat = "low"

      current = node.children
    }
  }

  return root
}

function mapToTree(map: Map<string, TopicNode>): any[] {
  return Array.from(map.values()).map((node) => ({
    id: node.id,
    label: node.label,
    count: node.count,
    heat: node.heat,
    children: node.children.size > 0 ? mapToTree(node.children) : undefined,
  }))
}

export { mapToTree }

let messageTimestamps: number[] = []
let mpsInterval: ReturnType<typeof setInterval> | null = null

export const useMqttStore = create<MqttState>((set, get) => ({
  profiles: [],
  activeProfileId: null,
  status: "disconnected",
  client: null,
  error: null,
  messages: [],
  maxMessages: 10000,
  topicTree: new Map(),
  activeSubscriptions: new Set(),
  messagesPerSecond: 0,
  totalMessages: 0,

  addProfile: (profile) =>
    set((state) => ({ profiles: [...state.profiles, profile] })),

  removeProfile: (id) =>
    set((state) => ({
      profiles: state.profiles.filter((p) => p.id !== id),
      activeProfileId: state.activeProfileId === id ? null : state.activeProfileId,
    })),

  updateProfile: (id, updates) =>
    set((state) => ({
      profiles: state.profiles.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    })),

  connect: (profileId) => {
    const state = get()
    if (state.client) {
      state.client.end(true)
    }

    const profile = state.profiles.find((p) => p.id === profileId)
    if (!profile) return

    set({ status: "connecting", activeProfileId: profileId, error: null })

    const protocolMap: Record<string, string> = {
      mqtt: "ws://",
      mqtts: "wss://",
      ws: "ws://",
      wss: "wss://",
    }

    const url = `${protocolMap[profile.protocol]}${profile.host}:${profile.port}`

    const options: IClientOptions = {
      clientId: profile.clientId,
      username: profile.username || undefined,
      password: profile.password || undefined,
      keepalive: profile.keepAlive,
      clean: profile.cleanSession,
      reconnectPeriod: profile.autoReconnect ? profile.reconnectInterval * 1000 : 0,
      connectTimeout: 10000,
      protocolVersion: profile.mqttVersion === "5.0" ? 5 : 4,
    }

    try {
      const client = mqtt.connect(url, options)

      client.on("connect", () => {
        set({ status: "connected", client })

        const subs = get().activeSubscriptions
        for (const topic of subs) {
          client.subscribe(topic)
        }

        if (mpsInterval) clearInterval(mpsInterval)
        messageTimestamps = []
        mpsInterval = setInterval(() => {
          const now = Date.now()
          messageTimestamps = messageTimestamps.filter((t) => now - t < 1000)
          set({ messagesPerSecond: messageTimestamps.length })
        }, 200)
      })

      client.on("message", (topic, payload, packet) => {
        const now = new Date()
        const timestamp = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}:${now.getSeconds().toString().padStart(2, "0")}.${now.getMilliseconds().toString().padStart(3, "0")}`

        const msg: MqttMessage = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          timestamp,
          topic,
          payload: payload.toString(),
          qos: packet.qos as 0 | 1 | 2,
          retained: packet.retain,
          size: payload.length,
        }

        messageTimestamps.push(Date.now())

        set((state) => {
          const newMessages = [...state.messages, msg].slice(-state.maxMessages)
          const newTree = buildTopicTree(newMessages)
          return {
            messages: newMessages,
            topicTree: newTree,
            totalMessages: state.totalMessages + 1,
          }
        })
      })

      client.on("error", (err) => {
        set({ status: "error", error: err.message })
      })

      client.on("close", () => {
        set({ status: "disconnected", client: null })
        if (mpsInterval) {
          clearInterval(mpsInterval)
          mpsInterval = null
        }
      })

      client.on("offline", () => {
        set({ status: "error", error: "Client offline" })
      })

      client.on("reconnect", () => {
        set({ status: "connecting" })
      })
    } catch (err) {
      set({
        status: "error",
        error: err instanceof Error ? err.message : "Connection failed",
      })
    }
  },

  disconnect: () => {
    const state = get()
    if (state.client) {
      state.client.end(true)
    }
    if (mpsInterval) {
      clearInterval(mpsInterval)
      mpsInterval = null
    }
    set({
      status: "disconnected",
      client: null,
      activeProfileId: null,
      messagesPerSecond: 0,
    })
  },

  subscribe: (topic) => {
    const state = get()
    if (state.client && state.status === "connected") {
      state.client.subscribe(topic)
      set((prev) => {
        const newSubs = new Set(prev.activeSubscriptions)
        newSubs.add(topic)
        return { activeSubscriptions: newSubs }
      })
    }
  },

  unsubscribe: (topic) => {
    const state = get()
    if (state.client && state.status === "connected") {
      state.client.unsubscribe(topic)
      set((prev) => {
        const newSubs = new Set(prev.activeSubscriptions)
        newSubs.delete(topic)
        return { activeSubscriptions: newSubs }
      })
    }
  },

  publish: (topic, payload, qos, retain) => {
    const state = get()
    if (state.client && state.status === "connected") {
      state.client.publish(topic, payload, { qos, retain })
    }
  },

  clearMessages: () =>
    set({
      messages: [],
      topicTree: new Map(),
      totalMessages: 0,
      messagesPerSecond: 0,
    }),
}))
