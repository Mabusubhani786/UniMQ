export interface MqttConfig {
  host: string
  port: number
  protocol: "mqtt" | "mqtts" | "ws" | "wss"
  clientId?: string
  username?: string
  password?: string
  keepAlive?: number
  cleanSession?: boolean
  mqttVersion?: "3.1.1" | "5.0"
  reconnectPeriod?: number
  connectTimeout?: number
}

export interface MqttMessage {
  topic: string
  payload: string
  qos: 0 | 1 | 2
  retained: boolean
  timestamp: string
}

export interface MqttEvent {
  type: "connected" | "disconnected" | "error" | "reconnecting" | "message"
  payload: {
    message?: string
    topic?: string
    payload?: string
    qos?: 0 | 1 | 2
    retained?: boolean
  }
}

export interface MqttState {
  isConnected: boolean
  status: "disconnected" | "connecting" | "connected" | "error" | "reconnecting"
  errorMessage: string | null
  subscriptions: string[]
  messages: MqttMessage[]
}
