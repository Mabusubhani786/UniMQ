"use client"

import { Dialog } from "@base-ui/react/dialog"
import { PreviewCard } from "@base-ui/react/preview-card"
import { AlertCircle, Check, Circle, Info, Loader, X } from "lucide-react"
import type { ReactElement, ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function Status({
  children,
  tone = "neutral",
}: {
  children: ReactNode
  tone?: "neutral" | "good" | "pending" | "alert"
}) {
  const Icon = {
    neutral: Circle,
    good: Check,
    pending: Loader,
    alert: AlertCircle,
  }[tone]
  return (
    <span className={cn("status", `status-${tone}`)}>
      <Icon aria-hidden="true" />
      {children}
    </span>
  )
}

export function ScreenHeader({
  title,
  children,
  scope,
}: {
  title: string
  children?: ReactNode
  scope?: string
}) {
  return (
    <header className="screen-header">
      <div>
        <h1>{title}</h1>
        {scope && <p className="muted">{scope}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </header>
  )
}

export function GlassDialog({
  title,
  description,
  children,
  trigger,
  sheet = false,
}: {
  title: string
  description: string
  children: ReactNode
  trigger: ReactElement
  sheet?: boolean
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger render={trigger} />
      <Dialog.Portal>
        <Dialog.Backdrop className="dialog-backdrop" />
        <Dialog.Viewport
          className={cn("dialog-viewport", sheet && "dialog-sheet")}
        >
          <Dialog.Popup className="glass-overlay dialog-panel">
            <header className="dialog-heading">
              <div>
                <Dialog.Title>{title}</Dialog.Title>
                <Dialog.Description>{description}</Dialog.Description>
              </div>
              <Dialog.Close
                render={
                  <Button variant="ghost" size="icon" aria-label="Close" />
                }
              >
                <X />
              </Dialog.Close>
            </header>
            <div className="dialog-content">{children}</div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function MetadataPreview({
  title,
  details,
}: {
  title: string
  details: [string, string][]
}) {
  const summary = (
    <dl className="metadata">
      {details.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
  return (
    <>
      <span className="pointer-preview">
        <PreviewCard.Root>
          <PreviewCard.Trigger
            delay={180}
            closeDelay={160}
            render={
              <button
                type="button"
                className="preview-icon"
                aria-label={`Preview ${title}`}
              />
            }
          >
            <Info aria-hidden="true" />
          </PreviewCard.Trigger>
          <PreviewCard.Portal>
            <PreviewCard.Positioner sideOffset={8} className="preview-position">
              <PreviewCard.Popup className="glass-card hover-preview">
                <strong>{title}</strong>
                {summary}
              </PreviewCard.Popup>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        </PreviewCard.Root>
      </span>
      <span className="touch-preview">
        <GlassDialog
          title={title}
          description="Details"
          trigger={
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Details for ${title}`}
            >
              <Info />
            </Button>
          }
        >
          {summary}
        </GlassDialog>
      </span>
    </>
  )
}

export function Empty({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <div className="empty-state">
      <Info aria-hidden="true" />
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  )
}
