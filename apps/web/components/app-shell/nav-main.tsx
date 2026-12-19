"use client"

import { Fragment } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar"

import { isActiveHref, NAV_GROUPS } from "./data"

// Margin's four sections, each in the markup App Shell 17 uses for its Quick
// Actions: it stays on the icon rail, where the group label hides and every
// item shows its title as a tooltip. On phones the sidebar is a drawer, and a
// link closes it so the page it opens is not left behind it.
//
// The icons are muted, text-muted-foreground/70, as the block draws its
// Pinned and Recent rows; the label keeps the button's colour and weight, so
// hover and the active page change the text and the background, not the icon.
//
// On the rail the labels are gone, so the groups' py-1 would leave an 8px gap
// between sections against 1px between items. py-0 there, with the 1px gap
// and the 4px inset moved onto SidebarContent (app-sidebar.tsx), gives every
// icon one 33px step. Padding eases with the label's own 200ms linear
// collapse, so nothing jumps mid-transition.
//
// The primitive hides a label on the rail by fading it and pulling it up its
// own height (-mt-8), which leaves an invisible 32px box over the item above
// it, catching that item's clicks and hovers. Here it shrinks to h-0 instead,
// clipped, over the same 200ms linear, so the items move exactly as before but
// nothing is left on top of them; pointer-events-none covers the transition.
//
// With the labels gone, a SidebarSeparator marks where one section ends and
// the next begins on the rail. Expanded, the labels do that, so the line sits
// in a box that is 0px tall and transparent there and 17px on the rail (8px,
// the line, 8px, shadcn's usual space around a sidebar separator), easing on
// the labels' 200ms linear: the items keep moving one way while it opens. It
// is 24px wide from a 12px inset, a step shorter than the 32px nav buttons,
// centred on their icon axis.
function RailSeparator() {
  return (
    <div className="ml-3 flex h-0 w-6 shrink-0 items-center overflow-hidden opacity-0 transition-[height,opacity] duration-200 ease-linear group-data-[collapsible=icon]:h-4.25 group-data-[collapsible=icon]:opacity-100">
      <SidebarSeparator className="mx-0" />
    </div>
  )
}

export function NavMain({ role = null }: { role?: string | null }) {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()

  // 过滤后再编号，避免管理组被隐藏时分隔线错位。
  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.adminOnly || role === "admin"),
  })).filter((group) => group.items.length > 0)

  return groups.map((group, index) => (
    <Fragment key={group.label}>
      {index > 0 && <RailSeparator />}
      <SidebarGroup className="transition-[padding] duration-200 ease-linear group-data-[collapsible=icon]:py-0">
        <SidebarGroupLabel className="overflow-hidden whitespace-nowrap transition-[height,opacity] group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:mt-0 group-data-[collapsible=icon]:h-0">
          {group.label}
        </SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            {group.items.map((item) => {
              const active = isActiveHref(pathname, item.href)

              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    tooltip={item.title}
                    isActive={active}
                    aria-current={active ? "page" : undefined}
                    render={<Link href={item.href} />}
                    onClick={() => {
                      if (isMobile) setOpenMobile(false)
                    }}
                  >
                    <item.icon className="size-4" aria-hidden="true" />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </Fragment>
  ))
}
