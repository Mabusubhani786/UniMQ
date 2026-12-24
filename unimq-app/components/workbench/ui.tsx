"use client"

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { PreviewCard } from "@base-ui/react/preview-card"
import { AlertCircle, Check, Circle, Info, Loader, X } from "lucide-react"
import type { ReactElement, ReactNode } from "react"
import {
  Dialog,
  DialogTrigger,
  DialogPortal,
  DialogClose,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Empty as EmptyState,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from "@/components/ui/empty"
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
    <Badge variant="outline" className={cn("status", `status-${tone}`)}>
      <Icon aria-hidden="true" />
      {children}
    </Badge>
  )
}

export function ScreenHeader({
  title,
  children,
  scope,
  subtitle,
}: {
  title: string
  children?: ReactNode
  scope?: string
  subtitle?: string
}) {
  return (
    <header className="screen-header">
      <div>
        <h1>
          {title}
          {scope && ` — ${scope}`}
        </h1>
        {subtitle && <p className="muted">{subtitle}</p>}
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
  className,
  open,
  onOpenChange,
}: {
  title: string
  description: string
  children: ReactNode
  trigger: ReactElement
  sheet?: boolean
  className?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={trigger} />
      <DialogPortal>
        <DialogPrimitive.Backdrop className="dialog-backdrop" />
        <DialogPrimitive.Viewport
          className={cn("dialog-viewport", sheet && "dialog-sheet")}
        >
          <DialogPrimitive.Popup
            className={cn("glass-overlay dialog-panel", className)}
          >
            <header className="dialog-heading">
              <div>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
              </div>
              <DialogClose
                render={
                  <Button variant="ghost" size="icon" aria-label="Close" />
                }
              >
                <X />
              </DialogClose>
            </header>
            <div className="dialog-content">{children}</div>
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPortal>
    </Dialog>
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
              <Info className="size-3" aria-hidden="true" />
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
    <EmptyState className="empty-state">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Info className="size-3" aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </EmptyState>
  )
}
