export const views = [
  "connections",
  "workbench",
  "history",
  "exports",
  "diagnostics",
  "settings",
] as const
export type View = (typeof views)[number]

export const topics = [
  "factory/line-1/temperature",
  "factory/line-1/pressure",
  "factory/line-1/status",
  "factory/line-2/temperature",
  "factory/line-2/status",
] as const

const sampleMessages = [
  [
    0,
    "14:22:08.412",
    "Inbound",
    1,
    false,
    { temperature: 23.7, unit: "°C", sensorId: "temp-l1-04" },
  ],
  [
    1,
    "14:22:07.904",
    "Inbound",
    0,
    false,
    { pressure: 101.8, unit: "kPa", sensorId: "press-l1-02" },
  ],
  [
    0,
    "14:22:07.410",
    "Inbound",
    1,
    false,
    { temperature: 23.4, unit: "°C", sensorId: "temp-l1-04" },
  ],
  [
    3,
    "14:22:06.898",
    "Inbound",
    1,
    false,
    { temperature: 21.6, unit: "°C", sensorId: "temp-l2-03" },
  ],
  [2, "14:22:06.405", "Outbound", 1, true, { state: "running", line: 1 }],
  [4, "14:22:04.208", "Inbound", 1, true, { state: "idle", line: 2 }],
  [
    0,
    "14:22:02.710",
    "Inbound",
    1,
    false,
    { temperature: 23.1, unit: "°C", sensorId: "temp-l1-04" },
  ],
  [
    1,
    "14:21:58.198",
    "Inbound",
    0,
    false,
    { pressure: 101.6, unit: "kPa", sensorId: "press-l1-02" },
  ],
  [2, "14:21:53.746", "Inbound", 1, false, { state: "running", line: 1 }],
] as const

export const messages = sampleMessages.map(
  ([topic, time, direction, qos, retained, value], index) => {
    const payload = JSON.stringify(value)
    return {
      id: index + 1,
      time,
      topic: topics[topic],
      direction,
      qos,
      retained,
      payload,
      bytes: new TextEncoder().encode(payload).length,
    }
  }
)
export type Message = (typeof messages)[number]

export const brokers = [
  {
    name: "Factory broker",
    host: "mqtt.example.test",
    port: 8883,
    transport: "TLS",
    protocol: "MQTT 5.0",
    status: "Connected",
  },
  {
    name: "Staging broker",
    host: "staging.example.test",
    port: 8084,
    transport: "WSS",
    protocol: "MQTT 5.0",
    status: "Reconnecting",
  },
  {
    name: "Lab broker",
    host: "lab.example.test",
    port: 1883,
    transport: "TCP",
    protocol: "MQTT 3.1.1",
    status: "Disconnected",
  },
] as const

export const events = [
  {
    time: "14:22:08",
    level: "Info",
    source: "Subscription",
    message: "Subscription granted at QoS 1",
    broker: "Factory broker",
  },
  {
    time: "14:21:54",
    level: "Warning",
    source: "Connection",
    message: "Reconnect scheduled after network timeout",
    broker: "Staging broker",
  },
  {
    time: "14:21:48",
    level: "Info",
    source: "TLS",
    message: "Server identity verified",
    broker: "Factory broker",
  },
  {
    time: "14:18:22",
    level: "Error",
    source: "Export",
    message: "Disk full · Export stopped",
    broker: "Factory broker",
  },
] as const

export function downloadSnapshot(
  records: Message[],
  format: "json" | "ndjson"
) {
  const content =
    format === "json"
      ? JSON.stringify(records, null, 2)
      : records.map((record) => JSON.stringify(record)).join("\n") + "\n"
  const url = URL.createObjectURL(
    new Blob([content], {
      type: format === "json" ? "application/json" : "application/x-ndjson",
    })
  )
  const link = document.createElement("a")
  link.href = url
  link.download = `unimq-preview.${format}`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
