import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import type { ReactNode } from "react"

export function FormField({
  label,
  hint,
  error,
  required,
  htmlFor,
  children,
  className,
}: {
  label: string
  hint?: string
  error?: string
  required?: boolean
  htmlFor?: string
  children: ReactNode
  className?: string
}) {
  const hintId = hint ? `${htmlFor}-hint` : undefined
  const errorId = error ? `${htmlFor}-error` : undefined

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor} className={cn(error && "text-error-text")}>
        {label}
        {required && <span className="ml-0.5 text-error">*</span>}
      </Label>
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">{hint}</p>
      )}
      <div aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}>
        {children}
      </div>
      {error && (
        <p id={errorId} className="text-xs text-error-text" role="alert">{error}</p>
      )}
    </div>
  )
}
