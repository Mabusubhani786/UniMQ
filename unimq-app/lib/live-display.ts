import type { workspaceLive } from "@/server/workbench/broker"

type Snapshot = ReturnType<typeof workspaceLive>
type LiveDisplay = {
  visible: Snapshot
  latest: Snapshot
  paused: boolean
}

export function initLiveDisplay(snapshot: Snapshot): LiveDisplay {
  return { visible: snapshot, latest: snapshot, paused: false }
}

export function updateLiveDisplay(
  state: LiveDisplay,
  action: { type: "snapshot"; snapshot: Snapshot } | { type: "toggle" }
): LiveDisplay {
  if (action.type === "toggle") {
    if (!state.latest.connected) return state
    return state.paused
      ? initLiveDisplay(state.latest)
      : { ...state, paused: true }
  }

  const { snapshot } = action
  if (
    !state.paused ||
    !snapshot.connected ||
    snapshot.generationId !== state.latest.generationId
  ) {
    return initLiveDisplay(snapshot)
  }
  return { ...state, latest: snapshot }
}
