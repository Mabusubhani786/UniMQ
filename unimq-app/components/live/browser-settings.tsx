"use client"

import { useEffect, useState } from "react"
import { defaultTopicPreferences } from "@/lib/topic-preferences"
import { defaultShortcuts } from "@/lib/shortcuts"
import { ContentSkeleton } from "@/components/ui/skeleton"
import { api, errorText } from "./api"
import { browserDataChanged, browserConnections } from "./browser-workbench"
import { WorkspaceSettings } from "./settings"
import { SettingsSheet } from "./settings-sheet"
import type { Profile } from "./types"

type Preferences = typeof defaultTopicPreferences & { theme: string }

async function settings() {
  const [workspace, preferences, shortcuts, profiles] = await Promise.all([
    browserConnections(),
    api<Preferences>("/settings"),
    api<typeof defaultShortcuts>("/settings/shortcuts"),
    api<{ records: Profile[] }>("/profiles"),
  ])
  return {
    activeWorkspaceId: workspace.active?.id,
    initialWorkspaces: workspace.records,
    initialTheme: preferences.theme,
    initialTopicPreferences: preferences,
    initialShortcuts: shortcuts,
    profiles: profiles.records,
  }
}

export function BrowserSettings({ intercepted, desktop = false }: { intercepted: boolean; desktop?: boolean }) {
  const [state, setState] = useState<
    { data: Awaited<ReturnType<typeof settings>> } | { error: string } | null
  >(null)
  useEffect(() => {
    let request = 0
    const load = () => {
      const current = ++request
      void settings().then(
        (data) => { if (current === request) setState({ data }) },
        (error: unknown) => { if (current === request) setState({ error: errorText(error) }) }
      )
    }
    load()
    window.addEventListener(browserDataChanged, load)
    return () => {
      request++
      window.removeEventListener(browserDataChanged, load)
    }
  }, [])

  return (
    <SettingsSheet intercepted={intercepted}>
      {!state ? (
        <ContentSkeleton label={desktop ? "Opening encrypted storage" : "Opening browser storage"} />
      ) : "error" in state ? (
        <p className="p-4" role="alert">{state.error}</p>
      ) : (
        <WorkspaceSettings {...state.data} />
      )}
    </SettingsSheet>
  )
}
