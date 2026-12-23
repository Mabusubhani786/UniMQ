"use client"

import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"
import { useActionState, useState } from "react"
import { api, errorText } from "./api"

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
}: {
  profilePath: string
  messagePath: string
}) {
  const [inferred, setInferred] = useState("")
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
          const saved = await api<SavedSchema>(messagePath + "/schema", {
            method: "POST",
            body: JSON.stringify({ name }),
          })
          setSchemas((previous) => [...previous, saved])
          return "Schema saved"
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
        return errorText(error)
      }
    },
    ""
  )
  return (
    <Collapsible className="form-details">
      <CollapsibleTrigger
        render={<Button type="button" variant="ghost" size="sm" />}
      >
        JSON schema
      </CollapsibleTrigger>
      <CollapsibleContent>
        <form className="form-stack" action={submit}>
          <Button
            type="submit"
            name="operation"
            value="infer"
            variant="outline"
            disabled={pending}
          >
            Infer JSON schema
          </Button>
          {inferred && (
            <>
              <div className="payload-panel">
                <pre className="mono" tabIndex={0}>
                  {inferred}
                </pre>
              </div>
              <Label>
                Schema name
                <Input name="name" maxLength={256} />
              </Label>
              <Button
                type="submit"
                name="operation"
                value="save"
                variant="outline"
                disabled={pending}
              >
                Save inferred schema
              </Button>
            </>
          )}
          <Button
            type="submit"
            name="operation"
            value="list"
            variant="outline"
            disabled={pending}
          >
            Load saved schemas
          </Button>
          {schemas.length > 0 && (
            <>
              <Label>
                Schema
                <NativeSelect name="schemaId">
                  {schemas.map((schema) => (
                    <NativeSelectOption key={schema.id} value={schema.id}>
                      {schema.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Label>
              <Button
                type="submit"
                name="operation"
                value="validate"
                disabled={pending}
              >
                Validate payload
              </Button>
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
      </CollapsibleContent>
    </Collapsible>
  )
}
