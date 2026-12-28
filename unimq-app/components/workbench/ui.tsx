"use client"

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { PreviewCard } from "@base-ui/react/preview-card"
import {
  AlertCircle,
  Check,
  Circle,
  Info,
  Loader,
  Server,
  X,
} from "lucide-react"
import { createContext, useContext } from "react"
import type { ReactElement, ReactNode } from "react"
import { createPortal } from "react-dom"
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

export const ScreenHeaderTarget = createContext<
  HTMLDivElement | null | undefined
>(undefined)

export function BrokerContext({
  name,
  host,
  connected,
  connecting = false,
}: {
  name: string
  host: string
  connected: boolean
  connecting?: boolean
}) {
  return (
    <span className="broker-context font-normal" data-connected={connected}>
      <Server size={14} aria-hidden="true" />
      <strong>{name}</strong>
      <span className="broker-host mono">{host}</span>
      <span className="broker-status" role="status">
        <span className="broker-status-dot" aria-hidden="true" />
        {connected ? "Connected" : connecting ? "Connecting…" : "Disconnected"}
      </span>
    </span>
  )
}

export function ScreenHeader({
  title,
  children,
  scope,
  subtitle,
  avatar,
}: {
  title: ReactNode
  children?: ReactNode
  scope?: string
  subtitle?: string
  avatar?: string
}) {
  const target = useContext(ScreenHeaderTarget)
  const content = (
    <>
      <div className="screen-header-identity" data-workspace={avatar !== undefined || undefined}>
        {avatar !== undefined && <span className="workspace-preview-avatar" aria-hidden="true">{avatar}</span>}
        <div className="min-w-0">
          <h1 title={typeof title === "string" ? title : undefined}>
            {title}
            {scope && ` — ${scope}`}
          </h1>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
      </div>
      {children && <div className="actions">{children}</div>}
    </>
  )
  if (target === undefined)
    return <header className="screen-header">{content}</header>

  return target
    ? createPortal(<div className="screen-header">{content}</div>, target)
    : null
}

export function GlassDialog({
  title,
  description,
  icon,
  children,
  trigger,
  sheet = false,
  className,
  open,
  onOpenChange,
  initialFocus,
  finalFocus,
}: {
  title: string
  description: string
  icon?: ReactNode
  children: ReactNode
  trigger?: ReactElement
  sheet?: boolean
  className?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  initialFocus?: DialogPrimitive.Popup.Props["initialFocus"]
  finalFocus?: DialogPrimitive.Popup.Props["finalFocus"]
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogPortal>
        <DialogPrimitive.Backdrop className="dialog-backdrop" />
        <DialogPrimitive.Viewport
          className={cn("dialog-viewport", sheet && "dialog-sheet")}
        >
          <DialogPrimitive.Popup
            className={cn("glass-overlay dialog-panel", className)}
            initialFocus={initialFocus}
            finalFocus={finalFocus}
          >
            <header className="dialog-heading">
              {icon}
              <div className="min-w-0 flex-1">
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
              </div>
              <DialogClose
                render={
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className={icon ? undefined : "hover:bg-transparent dark:hover:bg-transparent"}
                    aria-label="Close"
                  />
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
  icon: Icon = Info,
}: {
  title: string
  children: ReactNode
  icon?: typeof Info
}) {
  return (
    <EmptyState className="empty-state">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {children && <EmptyDescription>{children}</EmptyDescription>}
      </EmptyHeader>
    </EmptyState>
  )
}
