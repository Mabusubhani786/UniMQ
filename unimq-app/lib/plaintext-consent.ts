type Broker = {
  id: string
  transport: string
  host: string
  port: number
  username?: string | null
  websocketPath?: string | null
}

function endpoint(broker: Broker) {
  return JSON.stringify([
    broker.transport,
    broker.host,
    broker.port,
    broker.username ?? "",
    broker.websocketPath ?? "",
  ])
}

export function allowsPlaintext(broker: Broker) {
  try {
    return (
      localStorage.getItem(`unimq:plaintext:${broker.id}`) === endpoint(broker)
    )
  } catch {
    return false
  }
}

export function rememberPlaintext(broker: Broker, allowed: boolean) {
  try {
    const key = `unimq:plaintext:${broker.id}`
    if (allowed) localStorage.setItem(key, endpoint(broker))
    else localStorage.removeItem(key)
  } catch {
    // Browser storage can be unavailable.
  }
}
