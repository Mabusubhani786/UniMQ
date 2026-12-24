"use client"

import { CodeBlockContent } from "@/components/ui/code-block"
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/ui/password-input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { useActionState, useId, useState, type ComponentProps } from "react"
import { useRouter } from "next/navigation"
import { Status } from "@/components/workbench/ui"
import type { embeddedStatus } from "@/server/workbench/embedded-broker"
import type { listProfiles } from "@/server/workbench/profiles"
import type { queueHead, routingState } from "@/server/workbench/routing"
import type { scheduledState } from "@/server/workbench/scheduler"
import { actionFailure, actionSuccess, api } from "./api"

type AutomationSettingsProps = Readonly<{
  profiles: ReturnType<typeof listProfiles>
  broker: ReturnType<typeof embeddedStatus>
  routing: ReturnType<typeof routingState>
  scheduler: ReturnType<typeof scheduledState>
}>

function TextField({
  label,
  type,
  ...props
}: Readonly<ComponentProps<typeof Input> & { label: string }>) {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {type === "password" ? (
        <PasswordInput id={id} {...props} />
      ) : (
        <Input id={id} type={type} {...props} />
      )}
    </Field>
  )
}

export function AutomationSettings({
  profiles,
  broker,
  routing,
  scheduler,
}: AutomationSettingsProps) {
  const router = useRouter()
  const [entry, setEntry] = useState<{
    queueId: string
    record: NonNullable<ReturnType<typeof queueHead>>
  }>()
  const [status, submit, pending] = useActionState(
    async (_: string, fields: FormData) => {
      const value = (name: string) => String(fields.get(name) ?? "")
      const json = (path: string, method: string, body: unknown) =>
        api(path, { method, body: JSON.stringify(body) })
      try {
        const operation = value("operation")
        switch (operation) {
          case "broker-start": {
            const filters = (name: string) =>
              value(name)
                .split(/\r?\n|,/)
                .filter((item) => item !== "")
            await json("/embedded-broker", "POST", {
              port: Number(value("port")),
              principals: [
                {
                  username: value("username"),
                  password: value("password"),
                  publish: filters("publish"),
                  subscribe: filters("subscribe"),
                },
              ],
            })
            break
          }
          case "broker-stop":
            await api("/embedded-broker", { method: "DELETE" })
            break
          case "routing-toggle":
            await json("/routing", "PUT", { enabled: !routing.enabled })
            break
          case "create-queue":
            await json("/routing/queues", "POST", {
              name: value("name"),
              maxEntries: Number(value("maxEntries")),
              maxBytes: Number(value("maxBytes")),
            })
            break
          case "save-rule": {
            const id = value("ruleId")
            const rule = {
              name: value("name"),
              profileId: value("profileId"),
              queueId: value("queueId"),
              filter: value("filter"),
              enabled: value("enabled") === "yes",
              predicate: value("literal")
                ? { pointer: value("pointer"), literal: value("literal") }
                : undefined,
            }
            await (id
              ? json(`/routing/rules/${id}`, "PUT", {
                  ...rule,
                  revision: Number(value("revision")),
                })
              : json("/routing/rules", "POST", rule))
            break
          }
          case "inspect-queue": {
            const queueId = value("queueId")
            const record = await api<ReturnType<typeof queueHead>>(
              `/routing/queues/${queueId}/head`
            )
            setEntry(record ? { queueId, record } : undefined)
            return record ? "" : "Queue is empty"
          }
          case "acknowledge":
            if (!entry) return "Select a queue entry first"
            await api(
              `/routing/queues/${entry.queueId}/head/${entry.record.id}`,
              { method: "DELETE" }
            )
            setEntry(undefined)
            break
          case "scheduler-toggle":
            await json("/scheduler", "PUT", { enabled: !scheduler.enabled })
            break
          case "schedule":
            await json("/scheduler/jobs", "POST", {
              profileId: value("profileId"),
              topic: value("topic"),
              payload: value("payload"),
              encoding: "utf8",
              qos: Number(value("qos")),
              dueAt: new Date(value("dueAt")).getTime(),
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            })
            break
          case "cancel":
            await api(`/scheduler/jobs/${value("jobId")}`, { method: "DELETE" })
            break
        }
        const confirmation: Record<string, string> = {
          "broker-start": "Local MQTT broker started",
          "broker-stop": "Local MQTT broker stopped",
          "routing-toggle": routing.enabled
            ? "Routing disabled"
            : "Routing enabled",
          "create-queue": "Queue created",
          "save-rule": "Routing rule saved",
          acknowledge: "Queue entry acknowledged",
          "scheduler-toggle": scheduler.enabled
            ? "Scheduler disabled"
            : "Scheduler enabled",
          schedule: "Publish scheduled",
          cancel: "Scheduled publish canceled",
        }
        const title = confirmation[operation]
        if (title) actionSuccess(title)
        router.refresh()
        return ""
      } catch (error) {
        return actionFailure("Automation action failed", error)
      }
    },
    ""
  )

  const profileOptions = profiles.map(({ id, name }) => (
    <NativeSelectOption key={id} value={id}>
      {name}
    </NativeSelectOption>
  ))
  const queueOptions = routing.queues.map(({ id, name }) => (
    <NativeSelectOption key={id} value={id}>
      {name}
    </NativeSelectOption>
  ))
  const queueRuleForm = (rule?: (typeof routing.rules)[number]) => {
    const predicate = rule
      ? (JSON.parse(rule.predicate) as {
          pointer: string
          literal: string
        } | null)
      : null
    return (
      <form action={submit} className="form-stack">
        {rule && (
          <>
            <Input type="hidden" name="ruleId" value={rule.id} />
            <Input type="hidden" name="revision" value={rule.revision} />
          </>
        )}
        <FieldGroup>
          <TextField
            label="Rule name"
            name="name"
            defaultValue={rule?.name}
            required
            maxLength={256}
          />
          <NativeSelect
            aria-label="Source broker"
            name="profileId"
            defaultValue={rule?.profileId}
            required
          >
            {profileOptions}
          </NativeSelect>
          <NativeSelect
            aria-label="Destination queue"
            name="queueId"
            defaultValue={rule?.queueId}
            required
          >
            {queueOptions}
          </NativeSelect>
          <TextField
            label="Topic filter"
            name="filter"
            defaultValue={rule?.filter}
            required
            placeholder="devices/+/status"
          />
          <TextField
            label="JSON Pointer"
            name="pointer"
            defaultValue={predicate?.pointer}
            placeholder="/status"
          />
          <TextField
            label="Optional exact JSON scalar"
            name="literal"
            defaultValue={predicate?.literal}
            placeholder={'"ready"'}
          />
          <NativeSelect
            aria-label="Rule state"
            name="enabled"
            defaultValue={rule?.state === "disabled" ? "no" : "yes"}
          >
            <NativeSelectOption value="yes">Enabled</NativeSelectOption>
            <NativeSelectOption value="no">Disabled</NativeSelectOption>
          </NativeSelect>
        </FieldGroup>
        <Button
          type="submit"
          name="operation"
          value="save-rule"
          disabled={pending || !routing.enabled}
        >
          Save rule
        </Button>
      </form>
    )
  }

  return (
    <div className="form-stack">
      {status && <p role="status">{status}</p>}
      <Button variant="outline" type="button" onClick={() => router.refresh()}>
        Refresh status
      </Button>
      <section className="glass-card live-panel form-stack">
        <h2>Embedded broker</h2>
        <Status tone={broker.state === "running" ? "good" : "neutral"}>
          {broker.state}
        </Status>
        {broker.state === "running" ? (
          <form action={submit} className="form-stack">
            <p>
              {broker.host}:{broker.port} · {broker.clients} clients ·{" "}
              {broker.received} received
            </p>
            <Button
              variant="outline"
              type="submit"
              name="operation"
              value="broker-stop"
              disabled={pending}
            >
              Stop broker
            </Button>
          </form>
        ) : (
          <form action={submit} className="form-stack">
            <p>
              Loopback only. MQTT 3.1.1 with clean sessions. Credentials last
              until the broker stops.
            </p>
            <FieldGroup>
              <TextField
                label="Local port"
                name="port"
                type="number"
                min={1024}
                max={65535}
                defaultValue={1883}
                required
              />
              <TextField
                label="Username"
                name="username"
                autoComplete="off"
                required
              />
              <TextField
                label="Password (at least 16 characters)"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={16}
                maxLength={128}
                required
              />
              <TextField
                label="Publish filters (comma-separated)"
                name="publish"
                required
              />
              <TextField
                label="Subscribe filters (comma-separated)"
                name="subscribe"
                required
              />
            </FieldGroup>
            <Button
              type="submit"
              name="operation"
              value="broker-start"
              disabled={
                pending ||
                broker.state === "starting" ||
                broker.state === "stopping"
              }
            >
              Start broker
            </Button>
          </form>
        )}
      </section>
      <section className="glass-card live-panel form-stack">
        <h2>Queues and routing rules</h2>
        <form action={submit}>
          <Button
            variant="outline"
            type="submit"
            name="operation"
            value="routing-toggle"
            disabled={pending}
          >
            {routing.enabled ? "Pause routing" : "Enable routing"}
          </Button>
        </form>
        {routing.enabled && (
          <Collapsible className="form-details">
            <CollapsibleTrigger
              render={<Button type="button" variant="ghost" size="sm" />}
            >
              New queue
            </CollapsibleTrigger>
            <CollapsibleContent>
              <form action={submit} className="form-stack">
                <FieldGroup>
                  <TextField
                    label="Queue name"
                    name="name"
                    required
                    maxLength={256}
                  />
                  <TextField
                    label="Maximum entries"
                    name="maxEntries"
                    type="number"
                    defaultValue={100}
                    min={1}
                    max={100000}
                    required
                  />
                  <TextField
                    label="Maximum bytes"
                    name="maxBytes"
                    type="number"
                    defaultValue={1048576}
                    min={1}
                    max={536870912}
                    required
                  />
                </FieldGroup>
                <Button
                  type="submit"
                  name="operation"
                  value="create-queue"
                  disabled={pending}
                >
                  Create queue
                </Button>
              </form>
            </CollapsibleContent>
          </Collapsible>
        )}
        {routing.queues.map((queue) => (
          <form key={queue.id} action={submit} className="actions">
            <Input type="hidden" name="queueId" value={queue.id} />
            <span>
              {queue.name} · {queue.entries}/{queue.maxEntries} entries ·{" "}
              {queue.bytes} bytes
            </span>
            <Button
              variant="outline"
              type="submit"
              name="operation"
              value="inspect-queue"
              disabled={pending}
            >
              Inspect next entry
            </Button>
          </form>
        ))}
        {entry && (
          <form action={submit} className="form-stack">
            <p className="mono">{entry.record.topic}</p>
            <Collapsible className="form-details">
              <CollapsibleTrigger
                render={<Button type="button" variant="ghost" size="sm" />}
              >
                Payload (Base64)
              </CollapsibleTrigger>
              <CollapsibleContent>
                <CodeBlockContent
                  className="max-h-[45vh]"
                  aria-label="Base64 payload"
                >
                  {entry.record.base64}
                </CodeBlockContent>
              </CollapsibleContent>
            </Collapsible>
            <Button
              type="submit"
              name="operation"
              value="acknowledge"
              disabled={pending}
            >
              Acknowledge and remove entry
            </Button>
          </form>
        )}
        {routing.enabled &&
          profiles.length > 0 &&
          routing.queues.length > 0 && (
            <Collapsible className="form-details">
              <CollapsibleTrigger
                render={<Button type="button" variant="ghost" size="sm" />}
              >
                New routing rule
              </CollapsibleTrigger>
              <CollapsibleContent>{queueRuleForm()}</CollapsibleContent>
            </Collapsible>
          )}
        {routing.rules.map((rule) => (
          <Collapsible
            key={`${rule.id}:${rule.revision}`}
            className="form-details"
          >
            <CollapsibleTrigger
              render={<Button type="button" variant="ghost" size="sm" />}
            >
              {rule.name} · {rule.state}
            </CollapsibleTrigger>
            <CollapsibleContent>{queueRuleForm(rule)}</CollapsibleContent>
          </Collapsible>
        ))}
        {routing.attempts.length > 0 && (
          <Collapsible className="form-details">
            <CollapsibleTrigger
              render={<Button type="button" variant="ghost" size="sm" />}
            >
              Recent routing outcomes
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="plain-list">
                {routing.attempts.map((attempt) => (
                  <li key={attempt.id}>
                    {routing.rules.find((rule) => rule.id === attempt.ruleId)
                      ?.name ?? attempt.ruleId}{" "}
                    · {attempt.state}
                    {attempt.reason ? ` · ${attempt.reason}` : ""}
                  </li>
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        )}
      </section>
      <section className="glass-card live-panel form-stack">
        <h2>Scheduled publishes</h2>
        <form action={submit}>
          <Button
            variant="outline"
            type="submit"
            name="operation"
            value="scheduler-toggle"
            disabled={pending}
          >
            {scheduler.enabled ? "Pause scheduler" : "Enable scheduler"}
          </Button>
        </form>
        {scheduler.enabled && profiles.length > 0 && (
          <form action={submit} className="form-stack">
            <FieldGroup>
              <NativeSelect
                aria-label="Destination broker"
                name="profileId"
                required
              >
                {profileOptions}
              </NativeSelect>
              <TextField label="Publish topic" name="topic" required />
              <TextField label="Payload (UTF-8)" name="payload" />
              <TextField
                label="Publish at (local time)"
                name="dueAt"
                type="datetime-local"
                required
              />
              <NativeSelect
                aria-label="Publish QoS"
                name="qos"
                defaultValue="1"
              >
                <NativeSelectOption value="0">QoS 0</NativeSelectOption>
                <NativeSelectOption value="1">QoS 1</NativeSelectOption>
                <NativeSelectOption value="2">QoS 2</NativeSelectOption>
              </NativeSelect>
            </FieldGroup>
            <Button
              type="submit"
              name="operation"
              value="schedule"
              disabled={pending}
            >
              Schedule one-time publish
            </Button>
          </form>
        )}
        {scheduler.records.map((job) => (
          <form key={job.id} action={submit} className="actions">
            <Input type="hidden" name="jobId" value={job.id} />
            <span>
              {job.topic} ·{" "}
              <time dateTime={new Date(job.dueAt).toISOString()}>
                {new Date(job.dueAt).toISOString()}
              </time>{" "}
              · {job.state}
              {job.reason ? ` · ${job.reason}` : ""}
            </span>
            {(job.state === "pending" || job.state === "claimed") && (
              <Button
                variant="outline"
                type="submit"
                name="operation"
                value="cancel"
                disabled={pending}
              >
                Cancel publish
              </Button>
            )}
          </form>
        ))}
      </section>
    </div>
  )
}
