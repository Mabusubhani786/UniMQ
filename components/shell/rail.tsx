"use client"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Cable,
  LayoutDashboard,
  Search,
  Download,
  Settings,
  ScrollText,
  FolderOpen,
  Command,
} from "lucide-react"

const railItems = [
  { icon: Cable, label: "Connections", href: "/mqtt/connections" },
  { icon: LayoutDashboard, label: "Workspace", href: "/mqtt/workspace" },
  { icon: Search, label: "Search", href: "/mqtt/search" },
  { icon: Download, label: "Export", href: "/mqtt/export" },
  { icon: FolderOpen, label: "Workspaces", href: "/mqtt/workspaces" },
  { icon: Settings, label: "Settings", href: "/mqtt/settings" },
  { icon: ScrollText, label: "Logs", href: "/mqtt/logs" },
]

export function Rail({ className }: { className?: string }) {
  const pathname = usePathname()

  return (
    <nav
      className={cn(
        "flex w-14 flex-col items-center gap-1 border-r bg-sidebar py-2",
        className
      )}
    >
      {railItems.map((item) => {
        const isActive = pathname.startsWith(item.href)
        return (
          <Tooltip key={item.href}>
            <TooltipTrigger render={
              <Link
                href={item.href}
                className={cn(
                  buttonVariants({ variant: isActive ? "secondary" : "ghost", size: "icon" }),
                  isActive && "bg-accent text-accent-foreground"
                )}
              />
            }>
              <item.icon className="size-4" />
            </TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
          </Tooltip>
        )
      })}
      <div className="mt-auto" />
    </nav>
  )
}
