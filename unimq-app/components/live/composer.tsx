"use client"

import { SubmitButton } from "@/components/ui/submit-button"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatJsonPayload } from "@/lib/format-json-payload"
import { Label } from "@/components/ui/label"
import { useActionState, useMemo, useState } from "react"
import { Send } from "lucide-react"
import { actionFailure, actionSuccess, api } from "./api"
import type { Draft } from "./types"

const encodings = {
  utf8: "Raw",
  xml: "XML",
  json: "JSON",
  hex: "Hex",
  base64: "Base64",
} satisfies Record<Draft["encoding"], string>
const encodingOptions = Object.keys(encodings) as Draft["encoding"][]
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
  connected,
  topic,
  onTopicChange,
  onPublished,
}: {
  profileId: string
  connected: boolean
  topic: string
  onTopicChange: (topic: string) => void
  onPublished: (topic: string) => void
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
  const validTopic = topic.length > 0 && !/[+#\0]/.test(topic)
  const canSubmit =
    connected && validTopic && validQos && draft.payload.length > 0
  const canFormat = draft.encoding === "json" || draft.encoding === "xml"
  const formatted = useMemo(
    () =>
      view === "formatted" && canFormat
        ? inspectPayload(draft.payload, draft.encoding, true)
        : {},
    [canFormat, draft.encoding, draft.payload, view]
  )
  function updateDraft(change: Partial<Omit<Draft, "topic" | "qos">>) {
    setDraft((previous) => ({ ...previous, ...change }))
  }
  const root = `/profiles/${profileId}`
  const [result, submit, pending] = useActionState(
    async () => {
      setPayloadError("")
      if (!canSubmit) return ""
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
        }
        const published = await api<{ state: string }>(root + "/publishes", {
          method: "POST",
          body: JSON.stringify({
            ...command,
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
  const editor = (
    <CodeBlock>
      <Textarea
        id="publish-payload"
        aria-invalid={Boolean(payloadError)}
        aria-describedby={
          payloadError ? "publish-payload-error" : undefined
        }
        className="field-sizing-fixed h-40 resize-y font-mono leading-relaxed"
        placeholder="Enter message payload"
        spellCheck={false}
        value={draft.payload}
        onChange={(event) => {
          updateDraft({ payload: event.target.value })
          setPayloadError("")
        }}
      />
    </CodeBlock>
  )
  return (
    <Sheet>
      <SheetTrigger render={<Button type="button" size="sm" />}>
        <Send data-icon="inline-start" />
        Publish
      </SheetTrigger>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader className="shrink-0 border-b border-border p-4 pr-14">
          <SheetTitle id="publish-title">Publish</SheetTitle>
          <SheetDescription>Send a message to the broker.</SheetDescription>
        </SheetHeader>
        <form
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          action={submit}
          onReset={(event) => event.preventDefault()}
        >
          <ScrollArea
            className="flex-1"
            viewportProps={{
              role: "region",
              "aria-label": "Publish message fields",
            }}
          >
            <div className="form-stack min-w-0 p-4">
              <FieldGroup className="gap-4">
                <FieldGroup className="grid grid-cols-[minmax(0,1fr)_7rem_3.5rem] items-start gap-2">
                  <Field data-invalid={topic.length > 0 && !validTopic}>
                    <FieldLabel htmlFor="publish-topic">Topic</FieldLabel>
                    <Input
                      id="publish-topic"
                      required
                      value={topic}
                      className="font-mono"
                      placeholder="Select a topic or enter its path"
                      onChange={(event) => onTopicChange(event.target.value)}
                    />
                    {topic.length > 0 && !validTopic && (
                      <FieldError>
                        Enter a concrete topic without MQTT wildcards.
                      </FieldError>
                    )}
                  </Field>
                  <Field className="min-w-0">
                    <FieldLabel htmlFor="publish-encoding">
                      Payload encoding
                    </FieldLabel>
                    <Combobox
                      items={encodingOptions}
                      value={draft.encoding}
                      itemToStringLabel={(encoding) => encodings[encoding]}
                      onValueChange={(encoding) => {
                        if (encoding === null) return
                        updateDraft({ encoding })
                        setPayloadError("")
                        setView("raw")
                      }}
                    >
                      <ComboboxInput
                        id="publish-encoding"
                        placeholder="Select payload encoding"
                        className="w-full min-w-0"
                      />
                      <ComboboxContent>
                        <ComboboxList>
                          {(encoding: Draft["encoding"]) => (
                            <ComboboxItem key={encoding} value={encoding}>
                              {encodings[encoding]}
                            </ComboboxItem>
                          )}
                        </ComboboxList>
                      </ComboboxContent>
                    </Combobox>
                  </Field>
                  <Field data-invalid={!validQos} className="min-w-0">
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
                        placeholder="0–2"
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
                  {canFormat ? (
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
                        >
                          Formatted
                        </TabsTrigger>
                      </TabsList>
                      <TabsContent value="raw">
                        {editor}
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
                  ) : editor}
                  {payloadError && (
                    <FieldError id="publish-payload-error">
                      {payloadError}
                    </FieldError>
                  )}
                </Field>
                <Label className="checkbox-field">
                  <Checkbox
                    checked={draft.retain}
                    onCheckedChange={(value) => updateDraft({ retain: value })}
                  />
                  Retain message
                </Label>
              </FieldGroup>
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
            </div>
          </ScrollArea>
          <SheetFooter className="shrink-0 flex-row justify-end border-t border-border px-4 py-3">
            <SubmitButton disabled={pending || !canSubmit}>
              <Send data-icon="inline-start" />
              Publish
            </SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
