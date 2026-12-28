"use client"

import type { ReactNode } from "react"
import { useRouter } from "next/navigation"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

export function SettingsSheet({
  children,
  intercepted,
}: {
  children: ReactNode
  intercepted: boolean
}) {
  const router = useRouter()
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (open) return
        if (intercepted) router.back()
        else router.replace("/connections")
      }}
    >
      <SheetContent
        data-settings-sheet=""
        className="connection-theme data-[side=right]:w-full data-[side=right]:sm:max-w-lg data-[side=right]:xl:max-w-xl"
      >
        <SheetHeader className="border-b px-4 py-3 pr-14">
          <SheetTitle>Settings</SheetTitle>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  )
}
