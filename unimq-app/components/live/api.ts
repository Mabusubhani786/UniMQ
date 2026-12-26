import { toast } from "sonner"

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (
    document.documentElement.hasAttribute("data-browser-workbench") ||
    document.documentElement.hasAttribute("data-client-workbench")
  ) {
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
