"use client"

import { useActionState, useState } from "react"
import { Button } from "@/components/ui/button"
import { GlassDialog } from "@/components/workbench/ui"
import { api, errorText } from "./api"
import type { Draft, Template } from "./types"

export function Composer({
  profileId,
  connected,
  initial,
  replayObservedAt,
  savedTemplates,
  onPublished,
}: {
  profileId: string
  connected: boolean
  initial: Draft
  replayObservedAt?: number
  savedTemplates: Template[]
  onPublished: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [topicEdited, setTopicEdited] = useState(false)
  const activeTopic = topicEdited ? draft.topic : initial.topic
  const [properties, setProperties] = useState(() =>
    initial.properties && Object.keys(initial.properties).length
      ? JSON.stringify(initial.properties, null, 2)
      : ""
  )
  const originalProperties =
    initial.properties && Object.keys(initial.properties).length
      ? JSON.stringify(initial.properties, null, 2)
      : ""
  const isReplay = replayObservedAt !== undefined
  const expiry = initial.properties?.messageExpiryInterval
  function updateDraft(change: Partial<Draft>) {
    setTopicEdited(true)
    setDraft({ ...draft, topic: activeTopic, ...change })
  }
  const [templates, setTemplates] = useState(savedTemplates)
  const [templateError, setTemplateError] = useState("")
  const root = `/profiles/${profileId}`
  const [result, submit, pending] = useActionState(
    async (_: string, form: FormData) => {
      try {
        const command = {
          ...draft,
          topic: activeTopic,
          properties: properties.trim() ? JSON.parse(properties) : undefined,
        }
        if (form.get("intent") === "template") {
          const inserted = await api<{ id: string }>(root + "/templates", {
            method: "POST",
            body: JSON.stringify({ ...command, name: form.get("name") }),
          })
          setTemplates([
            ...templates,
            { id: inserted.id, name: String(form.get("name")) },
          ])
          return "Template saved"
        }
        if (
          replayObservedAt !== undefined &&
          expiry !== undefined &&
          properties === originalProperties
        ) {
          const remaining =
            expiry -
            Math.ceil(Math.max(0, Date.now() - replayObservedAt) / 1000)
          if (remaining <= 0)
            return "Original message expiry elapsed. Edit the MQTT 5 properties to set a new expiry."
          command.properties.messageExpiryInterval = remaining
        }
        if (
          command.retain &&
          command.payload === "" &&
          form.get("confirmClear") !== "on"
        )
          return "Confirm clearing the broker’s retained value before publishing."
        const published = await api<{ state: string }>(root + "/publishes", {
          method: "POST",
          body: JSON.stringify({ ...command, requestId: crypto.randomUUID() }),
        })
        onPublished()
        return `Publish outcome: ${published.state}`
      } catch (error) {
        return errorText(error)
      }
    },
    ""
  )
  return (
    <GlassDialog
      title={isReplay ? "Review replay draft" : "Publish message"}
      description="Review the broker, topic, and payload before sending."
      sheet
      trigger={<Button>{isReplay ? "Replay" : "Publish"}</Button>}
    >
      <form className="form-stack" action={submit}>
        {!isReplay && templates.length > 0 && (
          <label>
            Load template
            <select
              defaultValue=""
              onChange={async (event) => {
                const value = event.target.value
                if (!value) return
                try {
                  const loaded = await api<Draft>(
                    root + "/templates/" + encodeURIComponent(value)
                  )
                  setTopicEdited(true)
                  setDraft({
                    topic: loaded.topic,
                    payload: loaded.payload,
                    encoding: loaded.encoding,
                    qos: loaded.qos,
                    retain: loaded.retain,
                  })
                  setProperties(
                    loaded.properties
                      ? JSON.stringify(loaded.properties, null, 2)
                      : ""
                  )
                  setTemplateError("")
                } catch (error) {
                  setTemplateError(errorText(error))
                }
              }}
            >
              <option value="">Select template</option>
              {templates.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Topic
          <input
            required
            value={activeTopic}
            className="mono"
            onChange={(event) => updateDraft({ topic: event.target.value })}
          />
        </label>
        <div className="field-grid">
          <label>
            QoS
            <select
              value={draft.qos}
              onChange={(event) =>
                updateDraft({
                  qos: Number(event.target.value) as Draft["qos"],
                })
              }
            >
              <option>0</option>
              <option>1</option>
              <option>2</option>
            </select>
          </label>
          <label>
            Payload encoding
            <select
              value={draft.encoding}
              onChange={(event) =>
                updateDraft({
                  encoding: event.target.value as Draft["encoding"],
                })
              }
            >
              <option value="utf8">Text</option>
              <option value="json">JSON</option>
              <option value="hex">Hex</option>
              <option value="base64">Base64</option>
            </select>
          </label>
        </div>
        <label>
          Payload
          <textarea
            rows={8}
            className="mono"
            value={draft.payload}
            onChange={(event) => updateDraft({ payload: event.target.value })}
          />
        </label>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={draft.retain}
            onChange={(event) => updateDraft({ retain: event.target.checked })}
          />{" "}
          Retain message
        </label>
        {draft.retain && draft.payload === "" && (
          <label className="checkbox-field">
            <input type="checkbox" name="confirmClear" />
            Clear the broker’s retained value for this topic
          </label>
        )}
        <details className="form-details">
          <summary>MQTT 5 properties</summary>
          {isReplay && expiry !== undefined && (
            <p className="muted">
              The original expiry is reduced by the time elapsed since capture.
              Edit the properties to set a new expiry.
            </p>
          )}
          <label>
            Properties as JSON
            <textarea
              rows={4}
              value={properties}
              onChange={(event) => {
                updateDraft({})
                setProperties(event.target.value)
              }}
            />
          </label>
        </details>
        <Button
          type="submit"
          name="intent"
          value="publish"
          disabled={pending || !connected}
        >
          Publish
        </Button>
        <label>
          Template name
          <input name="name" maxLength={256} />
        </label>
        <Button
          type="submit"
          name="intent"
          value="template"
          variant="outline"
          disabled={pending}
        >
          Save template
        </Button>
        {templateError && <p role="alert">{templateError}</p>}
        {result && <p role="status">{result}</p>}
      </form>
    </GlassDialog>
  )
}
