"use client"

import { Eye, EyeOff } from "lucide-react"
import { useId, useState, type ComponentProps } from "react"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"

export function PasswordInput({
  id,
  disabled,
  secretLabel = "password",
  ...props
}: Omit<ComponentProps<"input">, "type"> & { secretLabel?: string }) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye

  return (
    <InputGroup>
      <InputGroupInput
        {...props}
        id={inputId}
        disabled={disabled}
        type={visible ? "text" : "password"}
      />
      <InputGroupAddon align="inline-end" className="shrink-0 py-0">
        <InputGroupButton
          size="icon-sm"
          className="rounded-md max-[599px]:size-10"
          disabled={disabled}
          aria-controls={inputId}
          aria-label={`${visible ? "Hide" : "Show"} ${secretLabel}`}
          onClick={() => setVisible(!visible)}
        >
          <Icon aria-hidden="true" />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  )
}
