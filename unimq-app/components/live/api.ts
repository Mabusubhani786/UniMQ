import { toast } from "sonner"

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (document.documentElement.hasAttribute("data-browser-workbench")) {
    const { browserRequest } = await import("./browser-workbench")
    return (await browserRequest(path, init)) as T
  }
  const headers = new Headers(init?.headers)
  if (init?.body) headers.set("Content-Type", "application/json")
  const response = await fetch(`/api${path}`, {
    ...init,
    headers,
    cache: "no-store",
  })
  if (response.status === 204) return undefined as T
  const result = await response.json()
  if (!response.ok)
    throw new Error(
      typeof result.error === "string"
        ? result.error
        : "Workbench request failed"
    )
  return result as T
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : "The workbench request failed"
}

export function actionSuccess(title: string, description?: string) {
  toast.success(description ? `${title}. ${description}` : title)
}

export function actionFailure(title: string, error: unknown) {
  const description = typeof error === "string" ? error : errorText(error)
  toast.error(`${title}. ${description}`)
  return description
}

let pendingConnection: { profileId: string; result: Promise<string | null> } | undefined

export function openProfileConnection(profileId: string, credentials = {}) {
  const result = api(`/profiles/${profileId}/connect`, {
    method: "POST",
    body: JSON.stringify(credentials),
  }).then(() => null, errorText)
  pendingConnection = { profileId, result }
  return { href: `/workbench/${profileId}?connecting=1`, result }
}

export function takeProfileConnection(profileId: string) {
  if (pendingConnection?.profileId !== profileId) return
  const { result } = pendingConnection
  pendingConnection = undefined
  return result
}
