"use client"

import type { ComponentProps } from "react"
import { useFormStatus } from "react-dom"
import { Button } from "./button"
import { Spinner } from "./spinner"

export function SubmitButton({
  children,
  disabled,
  ...props
}: ComponentProps<typeof Button>) {
  const { pending, data } = useFormStatus()
  const busy = pending && (!props.name || data?.get(props.name) === props.value)

  return (
    <Button
      {...props}
      type="submit"
      disabled={disabled || pending}
      aria-busy={busy || undefined}
    >
      {busy && <Spinner data-icon="inline-start" aria-hidden="true" />}
      {children}
    </Button>
  )
}
