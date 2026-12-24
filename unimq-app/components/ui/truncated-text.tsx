"use client"

import { useEffect, useRef, useState, type ReactElement } from "react"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

export function TruncatedText({
  text,
  tooltipText = text,
  maxCharacters,
  className,
  render,
}: {
  text: string
  tooltipText?: string
  maxCharacters?: number
  className?: string
  render?: ReactElement
}) {
  const content = useRef<HTMLSpanElement>(null)
  const [overflows, setOverflows] = useState(false)
  const firstLine = text.split(/\r\n|[\r\n]/, 1)[0] ?? ""
  const characters = Array.from(firstLine)
  const limit = Math.max(1, maxCharacters ?? characters.length + 1)
  const shortened = firstLine !== text || characters.length > limit
  const displayText = shortened
    ? characters.slice(0, limit - 1).join("") + "…"
    : text
  const hasAlternateText = tooltipText !== text
  const truncated = shortened || overflows || hasAlternateText

  useEffect(() => {
    const element = content.current
    if (!element) return

    const measure = () => {
      setOverflows(element.scrollWidth > element.clientWidth)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    const frame = requestAnimationFrame(measure)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [displayText])

  return (
    <Tooltip disabled={!truncated}>
      <TooltipTrigger
        render={render ?? <span />}
        className={cn(
          "block min-w-0 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          className
        )}
        tabIndex={truncated ? 0 : undefined}
      >
        <span
          ref={content}
          className="block truncate"
          aria-hidden={shortened || hasAlternateText || undefined}
        >
          {displayText}
        </span>
        {(shortened || hasAlternateText) && (
          <span className="sr-only">{tooltipText}</span>
        )}
      </TooltipTrigger>
      <TooltipContent align="start">
        <span className="wrap-anywhere whitespace-pre-wrap">{tooltipText}</span>
      </TooltipContent>
    </Tooltip>
  )
}
