"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { FormField } from "@/components/patterns/form-field"
import { cn } from "@/lib/utils"
import { RefreshCw, Zap, ChevronDown, ChevronUp } from "lucide-react"

interface ConnectionFormData {
  name: string
  host: string
  port: number
  protocol: "mqtt" | "mqtts" | "ws" | "wss"
  mqttVersion: "3.1.1" | "5.0"
  username: string
  password: string
  clientId: string
  keepAlive: number
  cleanSession: boolean
  autoReconnect: boolean
  reconnectInterval: number
}

const defaultValues: ConnectionFormData = {
  name: "",
  host: "",
  port: 1883,
  protocol: "mqtt",
  mqttVersion: "5.0",
  username: "",
  password: "",
  clientId: `unimq-${Math.random().toString(16).slice(2, 8)}`,
  keepAlive: 60,
  cleanSession: true,
  autoReconnect: true,
  reconnectInterval: 5,
}

const portDefaults: Record<string, number> = {
  mqtt: 1883,
  mqtts: 8883,
  ws: 80,
  wss: 443,
}

export function ConnectionForm({
  initialData,
  onSubmit,
  onCancel,
  onTest,
  isSubmitting = false,
  autoConnect = false,
}: {
  initialData?: Partial<ConnectionFormData>
  onSubmit: (data: ConnectionFormData) => void
  onCancel?: () => void
  onTest?: (data: ConnectionFormData) => void
  isSubmitting?: boolean
  autoConnect?: boolean
}) {
  const [data, setData] = React.useState<ConnectionFormData>({
    ...defaultValues,
    ...initialData,
  })
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [showAuth, setShowAuth] = React.useState(true)
  const [showSession, setShowSession] = React.useState(false)
  const [showPassword, setShowPassword] = React.useState(false)

  const update = <K extends keyof ConnectionFormData>(
    key: K,
    value: ConnectionFormData[K]
  ) => {
    setData((prev) => {
      const next = { ...prev, [key]: value }
      if (key === "protocol" && portDefaults[value as string]) {
        next.port = portDefaults[value as string]
      }
      return next
    })
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: "" }))
  }

  const validate = (): boolean => {
    const e: Record<string, string> = {}
    if (!data.name.trim()) e.name = "Profile name is required"
    if (!data.host.trim()) e.host = "Host is required"
    if (data.port < 1 || data.port > 65535) e.port = "Port must be 1–65535"
    if (!data.clientId.trim()) e.clientId = "Client ID is required"
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (validate()) onSubmit(data)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-4">
        <h3 className="text-sm font-medium">Broker</h3>
        <FormField label="Profile name" required error={errors.name} htmlFor="conn-name">
          <Input
            id="conn-name"
            value={data.name}
            onChange={(e) => update("name", e.target.value)}
            placeholder="production-broker"
          />
        </FormField>

        <div className="space-y-1.5">
          <Label>Transport</Label>
          <div className="flex gap-1 rounded-lg border bg-muted p-0.5">
            {(["mqtt", "mqtts", "ws", "wss"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => update("protocol", t)}
                className={cn(
                  "flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  data.protocol === t
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <FormField label="Host" required error={errors.host} htmlFor="conn-host" className="col-span-2">
            <Input
              id="conn-host"
              value={data.host}
              onChange={(e) => update("host", e.target.value)}
              placeholder="broker.example.com"
            />
          </FormField>
          <FormField label="Port" required error={errors.port} htmlFor="conn-port">
            <Input
              id="conn-port"
              type="number"
              value={data.port}
              onChange={(e) => update("port", parseInt(e.target.value) || 0)}
            />
          </FormField>
        </div>

        <div className="space-y-1.5">
          <Label>Protocol Version</Label>
          <div className="flex gap-1 rounded-lg border bg-muted p-0.5">
            {(["3.1.1", "5.0"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => update("mqttVersion", v)}
                className={cn(
                  "flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  data.mqttVersion === v
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                MQTT {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      <Separator />

      <div className="space-y-3">
        <button
          type="button"
          onClick={() => setShowAuth(!showAuth)}
          className="flex w-full items-center justify-between text-sm font-medium"
        >
          <span>Authentication <span className="text-muted-foreground font-normal">(optional)</span></span>
          {showAuth ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </button>
        {showAuth && (
          <div className="space-y-3 pl-1">
            <FormField label="Username" htmlFor="conn-username">
              <Input
                id="conn-username"
                value={data.username}
                onChange={(e) => update("username", e.target.value)}
              />
            </FormField>
            <FormField label="Password" htmlFor="conn-password">
              <div className="relative">
                <Input
                  id="conn-password"
                  type={showPassword ? "text" : "password"}
                  value={data.password}
                  onChange={(e) => update("password", e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </FormField>
          </div>
        )}
      </div>

      <Separator />

      <div className="space-y-3">
        <button
          type="button"
          onClick={() => setShowSession(!showSession)}
          className="flex w-full items-center justify-between text-sm font-medium"
        >
          <span>Session <span className="text-muted-foreground font-normal">(advanced)</span></span>
          {showSession ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </button>
        {showSession && (
          <div className="space-y-3 pl-1">
            <FormField label="Client ID" error={errors.clientId} htmlFor="conn-clientid">
              <div className="flex gap-2">
                <Input
                  id="conn-clientid"
                  value={data.clientId}
                  onChange={(e) => update("clientId", e.target.value)}
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => update("clientId", `unimq-${Math.random().toString(16).slice(2, 8)}`)}
                >
                  <RefreshCw className="size-3.5" />
                </Button>
              </div>
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Keep alive (s)" htmlFor="conn-keepalive">
                <Input
                  id="conn-keepalive"
                  type="number"
                  value={data.keepAlive}
                  onChange={(e) => update("keepAlive", parseInt(e.target.value) || 0)}
                />
              </FormField>
              <FormField label="Reconnect interval (s)" htmlFor="conn-reconnect">
                <Input
                  id="conn-reconnect"
                  type="number"
                  value={data.reconnectInterval}
                  onChange={(e) => update("reconnectInterval", parseInt(e.target.value) || 0)}
                />
              </FormField>
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="conn-clean">Clean session</Label>
              <Switch
                id="conn-clean"
                checked={data.cleanSession}
                onCheckedChange={(v) => update("cleanSession", v)}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="conn-reconnect">Auto-reconnect</Label>
              <Switch
                id="conn-reconnect"
                checked={data.autoReconnect}
                onCheckedChange={(v) => update("autoReconnect", v)}
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-2 pt-2">
        {onTest && (
          <Button type="button" variant="outline" onClick={() => onTest(data)}>
            <Zap className="size-3.5" /> Test Connection
          </Button>
        )}
        <div className="flex-1" />
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Connecting..." : "Save & Connect"}
        </Button>
      </div>
    </form>
  )
}
