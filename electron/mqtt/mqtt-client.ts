import mqtt, { MqttClient } from "mqtt"
import type { IClientOptions } from "mqtt"
import type { MqttConfig, MqttEvent } from "./mqtt-types"

let client: MqttClient | null = null
let subscriptions: Set<string> = new Set()
let eventCallbacks: ((event: MqttEvent) => void)[] = []

export function onEvent(callback: (event: MqttEvent) => void) {
  eventCallbacks.push(callback)
  return () => {
    eventCallbacks = eventCallbacks.filter((cb) => cb !== callback)
  }
}

function emitEvent(event: MqttEvent) {
  eventCallbacks.forEach((callback) => callback(event))
}

function buildUrl(config: MqttConfig): string {
  const protocolMap: Record<string, string> = {
    mqtt: "mqtt://",
    mqtts: "mqtts://",
    ws: "ws://",
    wss: "wss://",
  }
  return `${protocolMap[config.protocol]}${config.host}:${config.port}`
}

export function connectMqtt(config: MqttConfig): { success: boolean; url?: string; error?: string } {
  if (client) {
    client.end(true)
    client = null
  }

  const url = buildUrl(config)

  const options: IClientOptions = {
    clientId: config.clientId || `unimq-${Date.now()}`,
    username: config.username || undefined,
    password: config.password || undefined,
    keepalive: config.keepAlive || 60,
    clean: config.cleanSession ?? true,
    reconnectPeriod: config.reconnectPeriod || 5000,
    connectTimeout: config.connectTimeout || 10000,
    protocolVersion: config.mqttVersion === "5.0" ? 5 : 4,
  }

  try {
    client = mqtt.connect(url, options)

    client.on("connect", () => {
      emitEvent({ type: "connected", payload: {} })
    })

    client.on("message", (topic, payload, packet) => {
      emitEvent({
        type: "message",
        payload: {
          topic,
          payload: payload.toString(),
          qos: packet.qos as 0 | 1 | 2,
          retained: packet.retain,
        },
      })
    })

    client.on("error", (err) => {
      disconnectMqtt()
      emitEvent({
        type: "error",
        payload: { message: err.message },
      })
    })

    client.on("close", () => {
      disconnectMqtt()
      emitEvent({ type: "disconnected", payload: {} })
    })

    client.on("offline", () => {
      emitEvent({
        type: "error",
        payload: { message: "Client offline" },
      })
    })

    client.on("reconnect", () => {
      emitEvent({ type: "reconnecting", payload: {} })
    })

    return { success: true, url }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Connection failed",
    }
  }
}

export function disconnectMqtt() {
  if (client) {
    client.end(true)
    client = null
  }
  subscriptions.clear()
}

export function subscribeMqtt(topic: string): { success: boolean } {
  if (client && client.connected) {
    client.subscribe(topic, (err) => {
      if (!err) {
        subscriptions.add(topic)
      }
    })
  }
  return { success: true }
}

export function unsubscribeMqtt(topic: string): { success: boolean } {
  if (client && client.connected) {
    client.unsubscribe(topic)
    subscriptions.delete(topic)
  }
  return { success: true }
}

export function publishMqtt(topic: string, payload: string, qos: 0 | 1 | 2, retain: boolean): { success: boolean } {
  if (client && client.connected) {
    client.publish(topic, payload, { qos, retain })
  }
  return { success: true }
}

export function getState(): { isConnected: boolean; status: string; subscriptions: string[] } {
  const isConnected = client?.connected ?? false
  const status = isConnected ? "connected" : "disconnected"
  return {
    isConnected,
    status,
    subscriptions: Array.from(subscriptions),
  }
}
