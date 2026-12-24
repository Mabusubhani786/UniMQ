export const autoExpandOptions = [0, 1, 2, 5, 10, "all"] as const
export const topicOrderOptions = [
  "default",
  "alphabetical",
  "messages",
  "topics",
] as const

export type TopicPreferences = {
  autoExpand: (typeof autoExpandOptions)[number]
  topicOrder: (typeof topicOrderOptions)[number]
}

export const defaultTopicPreferences: TopicPreferences = {
  autoExpand: 2,
  topicOrder: "default",
}

const preferenceEvent = "unimq-topic-preferences"
type PreferenceWindow = Window & { unimqTopicPreferences?: TopicPreferences }

export function currentTopicPreferences() {
  return (window as PreferenceWindow).unimqTopicPreferences
}

export function publishTopicPreferences(preferences: TopicPreferences) {
  const browser = window as PreferenceWindow
  browser.unimqTopicPreferences = preferences
  browser.dispatchEvent(new Event(preferenceEvent))
}

export function subscribeToTopicPreferences(callback: () => void) {
  window.addEventListener(preferenceEvent, callback)
  return () => window.removeEventListener(preferenceEvent, callback)
}
