export const brokerTransports = {
  tcp: { scheme: "mqtt", defaultPort: 1883, websocket: false, secure: false },
  tls: { scheme: "mqtts", defaultPort: 8883, websocket: false, secure: true },
  ws: { scheme: "ws", defaultPort: 80, websocket: true, secure: false },
  wss: { scheme: "wss", defaultPort: 443, websocket: true, secure: true },
} as const

export function brokerEndpoint({
  host,
  port,
  transport,
  websocketPath,
}: {
  host: string
  port: number | string
  transport: keyof typeof brokerTransports
  websocketPath?: string | null
}) {
  const { scheme, websocket } = brokerTransports[transport]
  const hostname = host.includes(":") ? `[${host}]` : host
  return `${scheme}://${hostname}:${port}${websocket ? websocketPath || "/mqtt" : ""}`
}

export function parseBrokerEndpoint(value: string) {
  const input = value.trim()
  if (/[\s\\?#]/.test(input))
    throw new Error(
      "Enter a broker URL without whitespace, a query, or a fragment."
    )
  const [, schemePart, authority] =
    /^(mqtts?|wss?):\/\/([^/]+)/i.exec(input) ?? []
  if (!schemePart || !authority)
    throw new Error("Use mqtt://, mqtts://, ws://, or wss://.")
  if (authority.includes("@"))
    throw new Error(
      "Enter your username and password in the credential fields."
    )
  const url = new URL(input)
  const schemes = { mqtt: "tcp", mqtts: "tls", ws: "ws", wss: "wss" } as const
  const scheme = schemePart.toLowerCase() as keyof typeof schemes
  const transport = schemes[scheme]
  const { defaultPort, websocket } = brokerTransports[transport]
  if (!websocket && url.pathname !== "" && url.pathname !== "/")
    throw new Error("Paths are only supported on WebSocket broker URLs.")
  const port = url.port ? Number(url.port) : defaultPort
  if (port < 1 || port > 65535)
    throw new Error("Broker port must be between 1 and 65535.")
  return {
    host: url.hostname.replace(/^\[|\]$/g, ""),
    port,
    transport,
    websocketPath: websocket ? url.pathname || "/mqtt" : undefined,
  }
}
