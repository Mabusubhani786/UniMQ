"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { Search as SearchIcon, Regex, CaseSensitive } from "lucide-react"

export default function SearchPage() {
  const [query, setQuery] = React.useState("")
  const [useRegex, setUseRegex] = React.useState(false)
  const [caseSensitive, setCaseSensitive] = React.useState(false)

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b px-6 py-3">
        <div className="relative flex-1">
          <SearchIcon className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search messages..."
            className="pl-9"
          />
        </div>
        <Button
          variant={useRegex ? "secondary" : "ghost"}
          size="icon-sm"
          onClick={() => setUseRegex(!useRegex)}
        >
          <Regex className="size-4" />
        </Button>
        <Button
          variant={caseSensitive ? "secondary" : "ghost"}
          size="icon-sm"
          onClick={() => setCaseSensitive(!caseSensitive)}
        >
          <CaseSensitive className="size-4" />
        </Button>
      </div>
      <div className="flex flex-1 overflow-hidden">
        <div className="w-64 shrink-0 border-r p-4 space-y-4">
          <h3 className="text-xs font-medium text-muted-foreground">Filters</h3>
          <div className="space-y-2 text-xs">
            <div className="font-medium">Connection</div>
            <div className="font-medium">Topic</div>
            <div className="font-medium">QoS</div>
            <div className="font-medium">Time range</div>
          </div>
        </div>
        <div className="flex-1 overflow-auto">
          <div className="flex items-center justify-center p-8 text-sm text-muted-foreground">
            {query ? "Searching..." : "Enter a search query to find messages."}
          </div>
        </div>
      </div>
    </div>
  )
}
