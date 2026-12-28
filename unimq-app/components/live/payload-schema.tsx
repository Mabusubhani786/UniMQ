"use client"

import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { GooeyInput } from "@/components/ui/gooey-input"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { ContentSkeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { SubmitButton } from "@/components/ui/submit-button"
import { startTransition, useActionState, useState } from "react"
import { actionFailure, actionSuccess, api } from "./api"
import { ScrollArea } from "@/components/ui/scroll-area"
import { TruncatedText } from "@/components/ui/truncated-text"

interface SavedSchema {
  id: string
  name: string
}
interface Validation {
  valid: boolean
  errors: { pointer: string; expected: string }[]
}

export function PayloadSchema({
  profilePath,
  messagePath,
  available,
  topic,
}: {
  profilePath: string
  messagePath: string
  available: boolean
  topic: string
}) {
  const [inferred, setInferred] = useState("")
  const [search, setSearch] = useState("")
  const [schemas, setSchemas] = useState<SavedSchema[]>([])
  const [validation, setValidation] = useState<Validation>()
  const [status, submit, pending] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        const operation = fields.get("operation")
        if (operation === "infer") {
          const result = await api<{ schema: object }>(messagePath + "/schema")
          setInferred(JSON.stringify(result.schema, null, 2))
        } else if (operation === "save") {
          const name = String(fields.get("name") ?? "").trim()
          if (!name) return "Enter a schema name"
          const saved = await api<SavedSchema>(profilePath + "/schemas", {
            method: "POST",
            body: JSON.stringify({ name, schema: inferred }),
          })
          setSchemas((previous) => [...previous, saved])
          actionSuccess("Payload schema saved")
          return ""
        } else if (operation === "list") {
          const result = await api<{ records: SavedSchema[] }>(
            profilePath + "/schemas"
          )
          setSchemas(result.records)
          if (!result.records.length) return "No saved schemas"
        } else {
          const schemaId = fields.get("schemaId")
          if (!schemaId) return "Select a saved schema"
          setValidation(undefined)
          setValidation(
            await api<Validation>(messagePath + "/validate", {
              method: "POST",
              body: JSON.stringify({ schemaId }),
            })
          )
        }
        return ""
      } catch (error) {
        return actionFailure("Payload schema action failed", error)
      }
    },
    ""
  )
  const topicName = topic.split("/").filter(Boolean).at(-1) ?? topic
  const query = search.trim().toLowerCase()
  const matches = query
    ? inferred.split("\n").filter((line) => line.toLowerCase().includes(query))
    : []
  return (
    <Sheet
      onOpenChange={(open) => {
        if (!open) return
        setSearch("")
        setInferred("")
        setValidation(undefined)
        const fields = new FormData()
        fields.set("operation", "infer")
        startTransition(() => submit(fields))
      }}
    >
      <SheetTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!available || pending}
            aria-busy={pending || undefined}
          />
        }
      >
        {pending && !inferred && (
          <Spinner data-icon="inline-start" aria-hidden="true" />
        )}
        Infer JSON schema
      </SheetTrigger>
      <SheetContent className="live-payload-sheet gap-0 data-[side=right]:w-full motion-reduce:transition-none">
        <SheetHeader className="shrink-0 p-4 pr-14">
          <SheetTitle className="min-w-0">
            <TruncatedText text="Inferred JSON schema" />
          </SheetTitle>
        </SheetHeader>
        <div className="flex min-w-0 shrink-0 items-center justify-between gap-3 border-b border-border px-4 pb-3">
          <TruncatedText
            className="min-w-0 flex-1 font-mono text-xs font-medium"
            text={topicName}
            tooltipText={topic}
            maxCharacters={40}
          />
          <GooeyInput
            placeholder="Search schema"
            value={search}
            onValueChange={setSearch}
            className="max-w-[60%] shrink-0 justify-end"
            collapsedWidth={122}
            expandedWidth={142}
            expandedOffset={0}
          />
        </div>
        <ScrollArea
          className="flex-1"
          viewportProps={{ role: "region", "aria-label": "Schema tools" }}
        >
          <div className="grid grid-cols-1 content-start gap-3 p-4">
            {pending && !inferred && (
              <ContentSkeleton label="Loading inferred schema" />
            )}
            {inferred && (
              <>
                {query && (
                  <p className="text-xs text-muted-foreground" role="status">
                    {matches.length
                      ? `${matches.length} matching ${matches.length === 1 ? "line" : "lines"}`
                      : "No matching schema lines"}
                  </p>
                )}
                {(!query || matches.length > 0) && (
                  <CodeBlock
                    size="sm"
                    className="bg-(--payload-surface) text-[color:var(--payload-ink)]"
                  >
                    <CodeBlockContent
                      wrap
                      aria-label="JSON schema source"
                      className="max-h-[42vh]"
                    >
                      {query ? matches.join("\n") : inferred}
                    </CodeBlockContent>
                  </CodeBlock>
                )}
              </>
            )}
            <form className="grid gap-3" action={submit}>
              {inferred && (
                <>
                  <FieldGroup className="gap-2">
                    <Field>
                      <FieldLabel htmlFor="inferred-schema-name">
                        Schema name
                      </FieldLabel>
                      <Input
                        id="inferred-schema-name"
                        name="name"
                        placeholder="e.g. Device Telemetry"
                        maxLength={256}
                      />
                    </Field>
                  </FieldGroup>
                  <SubmitButton
                    name="operation"
                    value="save"
                    variant="outline"
                    size="sm"
                    disabled={pending}
                  >
                    Save inferred schema
                  </SubmitButton>
                </>
              )}
              <SubmitButton
                name="operation"
                value="list"
                variant="outline"
                size="sm"
                disabled={pending}
              >
                Load saved schemas
              </SubmitButton>
              {schemas.length > 0 && (
                <>
                  <FieldGroup className="gap-2">
                    <Field>
                      <FieldLabel htmlFor="saved-payload-schema">
                        Schema
                      </FieldLabel>
                      <NativeSelect id="saved-payload-schema" name="schemaId">
                        {schemas.map((schema) => (
                          <NativeSelectOption key={schema.id} value={schema.id}>
                            {schema.name}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </Field>
                  </FieldGroup>
                  <SubmitButton
                    name="operation"
                    value="validate"
                    size="sm"
                    disabled={pending}
                  >
                    Validate live payload
                  </SubmitButton>
                </>
              )}
              {status && <p role="status">{status}</p>}
              {validation && (
                <div role="status">
                  {validation.valid ? (
                    "Payload matches the schema."
                  ) : (
                    <ul>
                      {validation.errors.map(({ pointer, expected }, i) => (
                        <li key={i}>
                          <code>{pointer || "(root)"}</code> requires {expected}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </form>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  )
}
