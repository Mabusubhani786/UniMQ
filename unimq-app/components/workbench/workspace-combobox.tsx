"use client"

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { Skeleton } from "@/components/ui/skeleton"

type Workspace = { id: string; name: string }

export function WorkspaceCombobox({
  records,
  active,
  pending,
  onSelect,
}: {
  records: Workspace[]
  active?: string
  pending: boolean
  onSelect: (id: string) => void
}) {
  if (pending)
    return (
      <Skeleton
        className="h-8 w-56 max-w-full"
        role="status"
        aria-label="Loading workspace"
      />
    )

  return (
    <Combobox
      items={records}
      value={records.find(({ id }) => id === active) ?? null}
      itemToStringLabel={({ name }) => name}
      itemToStringValue={({ id }) => id}
      isItemEqualToValue={(item, value) => item.id === value.id}
      disabled={records.length === 0}
      onValueChange={(workspace) => {
        if (workspace && workspace.id !== active) onSelect(workspace.id)
      }}
    >
      <ComboboxInput
        className="w-56 max-w-full min-w-0"
        aria-label="Workspace"
        placeholder="Select a workspace"
        disabled={records.length === 0}
      />
      <ComboboxContent>
        <ComboboxEmpty>No matching workspaces</ComboboxEmpty>
        <ComboboxList>
          {(workspace: Workspace) => (
            <ComboboxItem key={workspace.id} value={workspace}>
              {workspace.name}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
