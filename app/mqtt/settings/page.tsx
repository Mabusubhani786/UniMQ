"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { SectionCard } from "@/components/patterns/section-card"

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <h1 className="text-lg font-medium">Settings</h1>

      <SectionCard title="History">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Messages kept per topic</Label>
              <p className="text-xs text-muted-foreground">1–10,000</p>
            </div>
            <Input type="number" defaultValue={50} className="w-24" />
          </div>
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Persist history to disk</Label>
            </div>
            <Switch defaultChecked />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Appearance">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Label>Theme</Label>
            <span className="text-sm text-muted-foreground">System</span>
          </div>
          <div className="flex items-center justify-between">
            <Label>UI Density</Label>
            <span className="text-sm text-muted-foreground">Comfortable</span>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Export">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Flush interval (ms)</Label>
            </div>
            <Input type="number" defaultValue={1000} className="w-24" />
          </div>
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Rotation size (MB)</Label>
            </div>
            <Input type="number" defaultValue={100} className="w-24" />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Connection">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Default keep-alive (s)</Label>
            </div>
            <Input type="number" defaultValue={60} className="w-24" />
          </div>
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Auto-reconnect</Label>
            </div>
            <Switch defaultChecked />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Data">
        <div className="flex gap-2">
          <Button variant="outline" size="sm">Export settings</Button>
          <Button variant="outline" size="sm">Import settings</Button>
          <Button variant="destructive" size="sm">Reset to defaults</Button>
        </div>
      </SectionCard>
    </div>
  )
}
