"use client"

import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetClose,
} from "@/components/ui/sheet"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldGroup } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useActionState, useState } from "react"
import { ArrowUpRight, CheckCircle2, AlertCircle } from "lucide-react"
import { api, errorText } from "./api"
import type { Draft, Template } from "./types"

export function Composer({
  profileId,
  profileName,
  connected,
  initial,
  savedTemplates,
}: {
  profileId: string
  profileName: string
  connected: boolean
  initial: Draft
  savedTemplates: Template[]
}) {
  const [draft, setDraft] = useState(initial)
  const [topicEdited, setTopicEdited] = useState(false)
  const activeTopic = topicEdited ? draft.topic : initial.topic
  const [properties, setProperties] = useState(() =>
    initial.properties && Object.keys(initial.properties).length
      ? JSON.stringify(initial.properties, null, 2)
      : ""
  )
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
          command.retain &&
          command.payload === "" &&
          form.get("confirmClear") !== "on"
        )
          return "Confirm clearing the broker’s retained value before publishing."
        const published = await api<{ state: string }>(root + "/publishes", {
          method: "POST",
          body: JSON.stringify({ ...command, requestId: crypto.randomUUID() }),
        })
        return `Publish outcome: ${published.state}`
      } catch (error) {
        return errorText(error)
      }
    },
    ""
  )
  return (
    <Sheet>
      <SheetTrigger render={<Button />}>
        <ArrowUpRight data-icon="inline-start" />
        Publish
      </SheetTrigger>
      <SheetContent className="publish-sheet">
        <SheetHeader>
          <SheetTitle>Publish message</SheetTitle>
          <SheetDescription>
            Review the broker, topic, and payload before sending.
          </SheetDescription>
        </SheetHeader>
        <form className="form-stack publish-form" action={submit}>
          <FieldGroup>
            <dl className="publish-scope">
              <dt>Broker</dt>
              <dd>{profileName}</dd>
            </dl>
            {templates.length > 0 && (
              <Label>
                Load template
                <NativeSelect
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
                  <NativeSelectOption value="">
                    Select template
                  </NativeSelectOption>
                  {templates.map((item) => (
                    <NativeSelectOption key={item.id} value={item.id}>
                      {item.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Label>
            )}
            <Label>
              Topic
              <Input
                required
                value={activeTopic}
                className="mono"
                onChange={(event) => updateDraft({ topic: event.target.value })}
              />
            </Label>
            <Label>
              Payload encoding
              <NativeSelect
                value={draft.encoding}
                onChange={(event) =>
                  updateDraft({
                    encoding: event.target.value as Draft["encoding"],
                  })
                }
              >
                <NativeSelectOption value="utf8">Text</NativeSelectOption>
                <NativeSelectOption value="json">JSON</NativeSelectOption>
                <NativeSelectOption value="hex">Hex</NativeSelectOption>
                <NativeSelectOption value="base64">Base64</NativeSelectOption>
              </NativeSelect>
            </Label>
            <Label>
              Payload
              <Textarea
                rows={7}
                className="mono"
                value={draft.payload}
                onChange={(event) =>
                  updateDraft({ payload: event.target.value })
                }
              />
            </Label>
            <FieldGroup className="field-grid">
              <div>
                <p id="publish-qos">QoS</p>
                <ToggleGroup
                  aria-labelledby="publish-qos"
                  variant="outline"
                  spacing={0}
                  value={[String(draft.qos)]}
                  onValueChange={(values) => {
                    const next = values[0]
                    if (next === "0" || next === "1" || next === "2")
                      updateDraft({ qos: Number(next) as Draft["qos"] })
                  }}
                >
                  <ToggleGroupItem value="0">0</ToggleGroupItem>
                  <ToggleGroupItem value="1">1</ToggleGroupItem>
                  <ToggleGroupItem value="2">2</ToggleGroupItem>
                </ToggleGroup>
              </div>
              <Label className="checkbox-field">
                <Checkbox
                  checked={draft.retain}
                  onCheckedChange={(value) => updateDraft({ retain: value })}
                />
                Retain message
              </Label>
            </FieldGroup>
            {draft.retain && draft.payload === "" && (
              <Label className="checkbox-field">
                <Checkbox name="confirmClear" />
                Clear the broker’s retained value for this topic
              </Label>
            )}
            <Collapsible className="form-details">
              <CollapsibleTrigger
                render={<Button type="button" variant="ghost" size="sm" />}
              >
                MQTT 5 properties
              </CollapsibleTrigger>
              <CollapsibleContent className="form-stack">
                <Label>
                  Properties as JSON
                  <Textarea
                    rows={4}
                    value={properties}
                    onChange={(event) => {
                      updateDraft({})
                      setProperties(event.target.value)
                    }}
                  />
                </Label>
              </CollapsibleContent>
            </Collapsible>
            <Alert>
              {connected ? <CheckCircle2 /> : <AlertCircle />}
              <AlertTitle>Review summary</AlertTitle>
              <AlertDescription>
                {connected
                  ? `Ready to submit to ${profileName} at QoS ${draft.qos}. Broker acknowledgement and subscriber delivery are separate.`
                  : "Connect the broker to publish this draft."}
              </AlertDescription>
            </Alert>
            <Label>
              Template name
              <Input name="name" maxLength={256} />
            </Label>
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
          </FieldGroup>
          <SheetFooter>
            <SheetClose render={<Button variant="outline" />}>
              Discard
            </SheetClose>
            <Button
              type="submit"
              name="intent"
              value="publish"
              disabled={pending || !connected}
            >
              Publish
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
