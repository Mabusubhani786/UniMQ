"use client"

import { useActionState, useState } from "react"
import { Button } from "@/components/ui/button"
import type {
  PayloadNode,
  comparePayloads,
  structuredPayload,
} from "@/server/workbench/structured-payload"
import { api, errorText } from "./api"

type Structured = ReturnType<typeof structuredPayload>
type Comparison = ReturnType<typeof comparePayloads>

function PayloadTree({ node }: { node: PayloadNode }) {
  return node.children ? (
    <details
      open={
        node.label === "JSON" || node.label === "XML" || node.label === "YAML"
      }
    >
      <summary className="mono">
        {node.label || "(empty key)"} ({node.children.length})
      </summary>
      <ul>
        {node.children.map((child, index) => (
          <li key={index}>
            <PayloadTree node={child} />
          </li>
        ))}
      </ul>
    </details>
  ) : (
    <p className="mono">
      <strong>{node.label || "(empty key)"}</strong> {node.text}
    </p>
  )
}

export function StructuredPayload({
  path,
  comparable,
}: {
  path: string
  comparable: { id: string; label: string }[]
}) {
  const [view, setView] = useState<Structured>()
  const [comparison, setComparison] = useState<Comparison>()
  const [status, submit, pending] = useActionState(
    async (_: string, fields: FormData) => {
      try {
        if (fields.get("operation") === "compare") {
          setComparison(undefined)
          const other = String(fields.get("other") ?? "")
          if (!other) return "Select another retained message"
          setComparison(
            await api<Comparison>(
              `${path}/compare?${new URLSearchParams({ other })}`
            )
          )
        } else {
          setView(undefined)
          const format = String(fields.get("format") ?? "")
          setView(
            await api<Structured>(
              `${path}/structured?${new URLSearchParams({ format })}`
            )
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
    <details className="form-details">
      <summary>Structured view and comparison</summary>
      <form className="form-stack" action={submit}>
        <label>
          Interpret as
          <select name="format" defaultValue="json">
            <option value="json">JSON</option>
            <option value="xml">XML</option>
            <option value="yaml">YAML</option>
            <option value="csv">CSV</option>
          </select>
        </label>
        <Button
          size="sm"
          variant="outline"
          type="submit"
          name="operation"
          value="interpret"
          disabled={pending}
        >
          Interpret payload
        </Button>
        {comparable.length > 0 && (
          <>
            <label>
              Compare with
              <select name="other">
                <option value="">Select a message</option>
                {comparable.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Button
              size="sm"
              variant="outline"
              type="submit"
              name="operation"
              value="compare"
              disabled={pending}
            >
              Compare bytes
            </Button>
          </>
        )}
        {status && <p role="alert">{status}</p>}
        {view?.tree && (
          <div className="payload-tree">
            <PayloadTree node={view.tree} />
          </div>
        )}
        {view?.rows && (
          <div className="table-scroll">
            <table className="data-table" aria-label="CSV payload">
              <tbody>
                {view.rows.map((row, index) => (
                  <tr key={index}>
                    {row.map((value, col) => (
                      <td key={col}>{value}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {comparison && (
          <div role="status">
            {comparison.equal ? (
              <p>Payload bytes match.</p>
            ) : (
              <>
                <p>
                  First difference at byte {comparison.start + 1}.{" "}
                  {comparison.left.changed} changed bytes in the selected
                  message and {comparison.right.changed} in the comparison.
                </p>
                <p className="mono">
                  Selected: {comparison.left.sampleHex || "—"}
                </p>
                <p className="mono">
                  Comparison: {comparison.right.sampleHex || "—"}
                </p>
              </>
            )}
          </div>
        )}
      </form>
    </details>
  )
}
