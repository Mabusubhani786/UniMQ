"use client"

import { useId } from "react"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { Label } from "@/components/ui/label"

type Option = { value: string; label: string }

export function SettingsCombobox({
  label,
  placeholder,
  options,
  value,
  onChange,
  disabled,
  name,
}: {
  label: string
  placeholder: string
  options: Option[]
  value: string | null
  onChange: (value: string) => void
  disabled?: boolean
  name?: string
}) {
  const id = useId()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] items-center gap-2">
      <Label htmlFor={id}>{label}</Label>
      {name && <input type="hidden" name={name} value={value ?? ""} />}
      <Combobox
        items={options}
        value={options.find((option) => option.value === value) ?? null}
        itemToStringLabel={(option) => option.label}
        isItemEqualToValue={(a, b) => a.value === b.value}
        disabled={disabled}
        onValueChange={(option) => {
          if (option && option.value !== value) onChange(option.value)
        }}
      >
        <ComboboxInput
          id={id}
          className="w-full min-w-0"
          placeholder={placeholder}
          disabled={disabled}
        />
        <ComboboxContent>
          <ComboboxEmpty>No matching options</ComboboxEmpty>
          <ComboboxList>
            {(option: Option) => (
              <ComboboxItem key={option.value} value={option}>
                {option.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  )
}
