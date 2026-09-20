"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useState } from "react"

type Severity = "standard" | "destructive" | "typed"

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  detail,
  confirmLabel,
  severity = "standard",
  typedConfirmation,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  detail?: string
  confirmLabel: string
  severity?: Severity
  typedConfirmation?: string
  onConfirm: () => void
}) {
  const [input, setInput] = useState("")
  const isTypedValid = severity === "typed" ? input === (typedConfirmation ?? "DELETE") : true

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {detail && <DialogDescription>{detail}</DialogDescription>}
        </DialogHeader>
        {severity === "typed" && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              Type <span className="font-mono font-medium">{typedConfirmation ?? "DELETE"}</span> to confirm.
            </p>
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={typedConfirmation ?? "DELETE"}
            />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant={severity === "destructive" || severity === "typed" ? "destructive" : "default"}
            disabled={!isTypedValid}
            onClick={() => { onConfirm(); onOpenChange(false); setInput("") }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
