import { create } from "zustand"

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

export interface MqttMessage {
  id: string
  timestamp: string
  topic: string
  payload: string
  qos: 0 | 1 | 2
  retained: boolean
  size: number
}

let messageTimestamps: number[] = []
let mpsInterval: ReturnType<typeof setInterval> | null = null

interface MqttState {
  profiles: ConnectionProfile[]
  activeProfileId: string | null
  status: ConnectionStatus
  error: string | null
  messages: MqttMessage[]
  totalMessages: number
  messagesPerSecond: number

  addProfile: (profile: ConnectionProfile) => void
  removeProfile: (id: string) => void
  addMessage: (message: MqttMessage) => void
  connect: (profileId: string) => Promise<void>
  disconnect: () => Promise<void>
  clearMessages: () => void
}

export const useMqttStore = create<MqttState>((set, get) => ({
  profiles: [],
  activeProfileId: null,
  status: "disconnected",
  error: null,
  messages: [],
  totalMessages: 0,
  messagesPerSecond: 0,

  addProfile: (profile) =>
    set((state) => ({ profiles: [...state.profiles, profile] })),

  removeProfile: (id) =>
    set((state) => ({
      profiles: state.profiles.filter((p) => p.id !== id),
    })),

  addMessage: (message) => {
    const msgs = get().messages
    const ts = get().totalMessages
    set({
      messages: [...msgs, message].slice(-10000),
      totalMessages: ts + 1,
    })
    messageTimestamps.push(Date.now())
    if (mpsInterval) clearInterval(mpsInterval)
    mpsInterval = setInterval(() => {
      const now = Date.now()
      messageTimestamps = messageTimestamps.filter((t) => now - t < 1000)
      set({ messagesPerSecond: messageTimestamps.length })
    }, 200)
  },

  connect: async (profileId) => {
    if (mpsInterval) {
      clearInterval(mpsInterval)
      mpsInterval = null
    }

    const profile = get().profiles.find((p) => p.id === profileId)
    if (!profile) return

    set({
      activeProfileId: profileId,
      status: "connecting",
      error: null,
      messages: [],
      totalMessages: 0,
      messagesPerSecond: 0,
    })

    if (typeof window !== "undefined" && "mqtt" in window) {
      const win = window as unknown as Window & { mqtt: { connect: (config: any) => Promise<{ success: boolean; error?: string }>; onEvent: (cb: (event: any) => void) => () => void; subscribe: (topic: string) => Promise<any> } }
      try {
        const result = await win.mqtt.connect(profile)
        if (result.success) {
          set({ status: "connected" })
          win.mqtt.onEvent((event) => {
          win.mqtt.subscribe('#')
            if (event.type === "message") {
              get().addMessage({
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                timestamp: new Date().toISOString(),
                topic: event.payload.topic || "",
                payload: event.payload.payload || "",
                qos: event.payload.qos ?? 0,
                retained: event.payload.retained ?? false,
                size: (event.payload.payload?.length ?? 0),
              })
            } else if (event.type === "connected") {
              set({ status: "connected" })
            } else if (event.type === "error") {
              set({ status: "error", error: event.payload.message || "Unknown error" })
            } else if (event.type === "disconnected") {
              set({ status: "disconnected" })
            }
          })
        } else {
          set({ status: "error", error: result.error || "Connection failed" })
        }
      } catch (err) {
        set({ status: "error", error: err instanceof Error ? err.message : "Connection failed" })
      }
      return
    }

    set({ status: "error", error: "TCP MQTT requires desktop app. Use ws/wss in browser." })
  },

  disconnect: async () => {
    if (mpsInterval) {
      clearInterval(mpsInterval)
      mpsInterval = null
    }
    set({
      status: "disconnected",
      messages: [],
      totalMessages: 0,
      messagesPerSecond: 0,
    })
  },

  clearMessages: () =>
    set({
      messages: [],
      totalMessages: 0,
      messagesPerSecond: 0,
    }),
}))
