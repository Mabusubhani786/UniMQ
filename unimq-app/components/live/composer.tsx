"use client"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Spinner } from "@/components/ui/spinner"
import { formatJsonPayload } from "@/lib/format-json-payload"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { useActionState, useMemo, useState } from "react"
import { Send } from "lucide-react"
import { actionFailure, actionSuccess, api, errorText } from "./api"
import type { Draft, Template } from "./types"

const encodings = {
  utf8: "Raw",
  xml: "XML",
  json: "JSON",
  hex: "Hex",
  base64: "Base64",
} satisfies Record<Draft["encoding"], string>
const qosLevels = ["0", "1", "2"]

function inspectPayload(
  payload: string,
  encoding: Draft["encoding"],
  format = false
) {
  if (!payload) return {}
  if (encoding === "json") {
    try {
      JSON.parse(payload)
      return format ? { preview: formatJsonPayload(payload) } : {}
    } catch {
      return { error: "Enter a valid JSON payload." }
    }
  }
  if (encoding === "xml") {
    const xml = new DOMParser().parseFromString(payload, "application/xml")
    if (
      xml.getElementsByTagNameNS(
        "http://www.mozilla.org/newlayout/xml/parsererror.xml",
        "parsererror"
      ).length
    )
      return { error: "Enter a well-formed XML payload." }
    if (format) {
      for (const element of xml.querySelectorAll("*")) {
        if (
          !element.children.length ||
          [...element.childNodes].some(
            (node) => node.nodeType !== Node.ELEMENT_NODE
          )
        )
          continue
        let depth = 0
        let ancestor: Element | null = element
        while (ancestor && depth < 16 && !ancestor.hasAttribute("xml:space")) {
          depth++
          ancestor = ancestor.parentElement
        }
        if (ancestor) continue
        const indent = "  ".repeat(depth)
        for (const child of [...element.children]) child.before("\n" + indent)
        element.append("\n" + indent.slice(2))
      }
      return { preview: new XMLSerializer().serializeToString(xml) }
    }
  }
  return {}
}

export function Composer({
  profileId,
  profileName,
  connected,
  topic,
  onTopicChange,
  onPublished,
  savedTemplates,
}: {
  profileId: string
  profileName: string
  connected: boolean
  topic: string
  onTopicChange: (topic: string) => void
  onPublished: (topic: string) => void
  savedTemplates: Template[]
}) {
  const [draft, setDraft] = useState<Omit<Draft, "topic" | "qos">>({
    payload: "",
    encoding: "utf8",
    retain: false,
  })
  const [qosInput, setQosInput] = useState("0")
  const [view, setView] = useState("raw")
  const [payloadError, setPayloadError] = useState("")
  const validQos = qosLevels.includes(qosInput)
  const canFormat = draft.encoding === "json" || draft.encoding === "xml"
  const formatted = useMemo(
    () =>
      view === "formatted" && canFormat
        ? inspectPayload(draft.payload, draft.encoding, true)
        : {},
    [canFormat, draft.encoding, draft.payload, view]
  )
  const [properties, setProperties] = useState("")
  const [confirmedClearTopic, setConfirmedClearTopic] = useState<string>()
  function updateDraft(change: Partial<Omit<Draft, "topic" | "qos">>) {
    setDraft((previous) => ({ ...previous, ...change }))
  }
  const [templates, setTemplates] = useState(savedTemplates)
  const [templateError, setTemplateError] = useState("")
  const root = `/profiles/${profileId}`
  const [result, submit, pending] = useActionState(
    async (_: string, form: FormData) => {
      setPayloadError("")
      if (!validQos) return ""
      const payloadIssue = inspectPayload(draft.payload, draft.encoding).error
      if (payloadIssue) {
        setPayloadError(payloadIssue)
        setView("raw")
        return ""
      }
      try {
        const command = {
          ...draft,
          qos: Number(qosInput) as Draft["qos"],
          topic,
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
          actionSuccess("Publish template saved")
          return ""
        }
        if (command.retain && command.payload === "") {
          if (confirmedClearTopic !== command.topic)
            return "Confirm clearing the broker’s retained value before publishing."
          setConfirmedClearTopic(undefined)
        }
        const published = await api<{ state: string }>(root + "/publishes", {
          method: "POST",
          body: JSON.stringify({
            ...command,
            encoding:
              command.retain && command.payload === ""
                ? "utf8"
                : command.encoding,
            requestId: crypto.randomUUID(),
          }),
        })
        if (published.state === "acknowledged" || published.state === "sent") {
          onPublished(command.topic)
          actionSuccess(
            published.state === "acknowledged"
              ? "Publish acknowledged"
              : "Message sent"
          )
          return ""
        }
        return actionFailure(
          "Publish not confirmed",
          `Publish outcome: ${published.state}`
        )
      } catch (error) {
        return actionFailure("Publish action failed", error)
      }
    },
    ""
  )
  return (
    <Card
      size="sm"
      className="mt-4 min-w-0"
      aria-labelledby="publish-title"
      role="region"
    >
      <CardHeader>
        <CardTitle id="publish-title" role="heading" aria-level={2}>
          Publish
        </CardTitle>
        <CardDescription className="wrap-anywhere">
          <Badge variant="outline" className="max-w-full whitespace-normal">
            {profileName}
          </Badge>
        </CardDescription>
      </CardHeader>
      <form
        className="form-stack min-w-0"
        action={submit}
        onReset={(event) => event.preventDefault()}
      >
        <CardContent className="form-stack min-w-0">
          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="publish-topic">Topic</FieldLabel>
              <Input
                id="publish-topic"
                required
                value={topic}
                className="font-mono"
                placeholder="Select a topic or enter its path"
                onChange={(event) => onTopicChange(event.target.value)}
              />
            </Field>
            <FieldGroup className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(11rem,16rem)]">
              <FieldSet className="min-w-0">
                <FieldLegend variant="label">Payload encoding</FieldLegend>
                <RadioGroup
                  aria-label="Payload encoding"
                  className="flex flex-wrap items-center gap-2"
                  value={draft.encoding}
                  onValueChange={(encoding) => {
                    if (
                      typeof encoding !== "string" ||
                      !Object.hasOwn(encodings, encoding)
                    )
                      return
                    updateDraft({ encoding: encoding as Draft["encoding"] })
                    setPayloadError("")
                    setView("raw")
                  }}
                >
                  {Object.entries(encodings).map(([value, label]) => (
                    <Field
                      key={value}
                      orientation="horizontal"
                      className="w-fit gap-2"
                    >
                      <FieldLabel className="flex! min-h-8 cursor-pointer items-center rounded-lg border border-border px-2.5">
                        <RadioGroupItem value={value} />
                        {label}
                      </FieldLabel>
                    </Field>
                  ))}
                </RadioGroup>
              </FieldSet>
              <Field data-invalid={!validQos} className="gap-2">
                <FieldLabel htmlFor="publish-qos">QoS</FieldLabel>
                <Combobox
                  items={qosLevels}
                  filter={null}
                  inputValue={qosInput}
                  value={validQos ? qosInput : null}
                  onInputValueChange={(value, details) => {
                    if (
                      details.reason === "input-change" ||
                      details.reason === "input-clear"
                    )
                      setQosInput(value)
                  }}
                  onValueChange={(value) => {
                    if (value !== null) setQosInput(value)
                  }}
                >
                  <ComboboxInput
                    id="publish-qos"
                    className="w-full"
                    inputMode="numeric"
                    placeholder="0, 1, or 2"
                    aria-invalid={!validQos}
                    aria-describedby={
                      !validQos ? "publish-qos-error" : undefined
                    }
                  />
                  <ComboboxContent>
                    <ComboboxList>
                      {(level: string) => (
                        <ComboboxItem key={level} value={level}>
                          {level}
                        </ComboboxItem>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
                {!validQos && (
                  <FieldError id="publish-qos-error">
                    Enter or select 0, 1, or 2.
                  </FieldError>
                )}
              </Field>
            </FieldGroup>
            <Field data-invalid={Boolean(payloadError)}>
              <FieldLabel
                htmlFor={view === "raw" ? "publish-payload" : undefined}
              >
                Payload
              </FieldLabel>
              <Tabs
                value={view}
                onValueChange={(value) => setView(String(value))}
              >
                <TabsList aria-label="Payload view">
                  <TabsTrigger type="button" value="raw">
                    Raw
                  </TabsTrigger>
                  <TabsTrigger
                    type="button"
                    value="formatted"
                    disabled={!canFormat}
                  >
                    Formatted
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="raw">
                  <CodeBlock>
                    <Textarea
                      id="publish-payload"
                      aria-invalid={Boolean(payloadError)}
                      aria-describedby={
                        payloadError ? "publish-payload-error" : undefined
                      }
                      className="field-sizing-fixed h-40 resize-y rounded-none font-mono leading-relaxed"
                      spellCheck={false}
                      value={draft.payload}
                      onChange={(event) => {
                        updateDraft({ payload: event.target.value })
                        setPayloadError("")
                      }}
                    />
                  </CodeBlock>
                </TabsContent>
                <TabsContent value="formatted">
                  {formatted.error ? (
                    <Alert variant="destructive">
                      <AlertDescription>
                        {formatted.error} Switch to Raw to edit.
                      </AlertDescription>
                    </Alert>
                  ) : formatted.preview ? (
                    <CodeBlock>
                      <CodeBlockContent
                        wrap
                        className="max-h-56"
                        aria-label="Formatted payload"
                      >
                        {formatted.preview}
                      </CodeBlockContent>
                    </CodeBlock>
                  ) : (
                    <FieldDescription>
                      Enter a payload in Raw to see its formatted preview.
                    </FieldDescription>
                  )}
                </TabsContent>
              </Tabs>
              {payloadError && (
                <FieldError id="publish-payload-error">
                  {payloadError}
                </FieldError>
              )}
            </Field>
            <FieldGroup className="gap-3">
              <Label className="checkbox-field">
                <Checkbox
                  checked={draft.retain}
                  onCheckedChange={(value) => updateDraft({ retain: value })}
                />
                Retain message
              </Label>
              {draft.retain && draft.payload === "" && (
                <Label className="checkbox-field">
                  <Checkbox
                    checked={confirmedClearTopic === topic}
                    onCheckedChange={(checked) =>
                      setConfirmedClearTopic(checked ? topic : undefined)
                    }
                  />
                  Clear the broker’s retained value for this topic
                </Label>
              )}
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
                        onTopicChange(loaded.topic)
                        setQosInput(String(loaded.qos))
                        setView("raw")
                        setPayloadError("")
                        setDraft({
                          payload: loaded.payload,
                          encoding: loaded.encoding,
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
            </FieldGroup>
          </FieldGroup>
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
                  onChange={(event) => setProperties(event.target.value)}
                />
              </Label>
            </CollapsibleContent>
          </Collapsible>
          <Collapsible className="form-details">
            <CollapsibleTrigger
              render={<Button type="button" variant="ghost" size="sm" />}
            >
              Save as template
            </CollapsibleTrigger>
            <CollapsibleContent className="form-stack">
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
            </CollapsibleContent>
          </Collapsible>
          {templateError && (
            <Alert variant="destructive">
              <AlertDescription>{templateError}</AlertDescription>
            </Alert>
          )}
          {result && (
            <Alert variant="destructive">
              <AlertDescription>{result}</AlertDescription>
            </Alert>
          )}
          {!connected && (
            <FieldDescription>
              Connect the broker to publish this draft.
            </FieldDescription>
          )}
        </CardContent>
        <CardFooter className="justify-end border-t border-border">
          <Button
            type="submit"
            name="intent"
            value="publish"
            disabled={pending || !connected || !validQos}
          >
            {pending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Send data-icon="inline-start" />
            )}
            Publish
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
