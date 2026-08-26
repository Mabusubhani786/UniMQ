"use client";

import { Home, Info, Mail, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverDescription,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const navItems = [
  { title: "Home", url: "/home", icon: Home },
  { title: "About", url: "/about", icon: Info },
  { title: "Contact", url: "/contact", icon: Mail },
];

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-10 flex-row items-center gap-2 border-b group-data-[collapsible=icon]:justify-center">
        <Avatar className="!size-5 !rounded-md">
          <AvatarFallback className="bg-sidebar-primary text-sidebar-primary-foreground !rounded-md text-[10px]">
            AX
          </AvatarFallback>
        </Avatar>
        <SidebarGroupLabel className="text-base group-data-[collapsible=icon]:hidden">
          UniMQ
        </SidebarGroupLabel>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    render={<Link href={item.url} />}
                    isActive={pathname === item.url}
                  >
                    <item.icon />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            <Popover>
              <PopoverTrigger
                nativeButton={false}
                render={<SidebarMenuButton />}
              >
                <User />
                <span>Profile</span>
              </PopoverTrigger>
              <PopoverContent side="right" align="end" sideOffset={12}>
                <PopoverHeader>
                  <PopoverTitle>John Doe</PopoverTitle>
                  <PopoverDescription>john@UniMQ.in</PopoverDescription>
                </PopoverHeader>
                <div className="text-xs text-muted-foreground">
                  UniMQ v0.0.1
                </div>
              </PopoverContent>
            </Popover>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
