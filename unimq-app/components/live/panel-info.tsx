"use client"

import { useId, type ReactNode } from "react"
import { InfoIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"

export function PanelInfo({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const descriptionId = useId()

  return (
    <HoverCard>
      <HoverCardTrigger
        delay={160}
        closeDelay={120}
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`About ${title.toLowerCase()}`}
            aria-describedby={descriptionId}
          />
        }
      >
        <InfoIcon aria-hidden="true" />
      </HoverCardTrigger>
      <span id={descriptionId} hidden>
        {children}
      </span>
      <HoverCardContent
        sideOffset={6}
        className="w-64 max-w-[calc(100vw-2rem)] rounded-xl p-3"
      >
        <p className="font-medium">{title}</p>
        <p className="mt-1">{children}</p>
      </HoverCardContent>
    </HoverCard>
  )
}
