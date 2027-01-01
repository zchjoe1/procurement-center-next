"use client"

import type { ReactNode } from "react"
import Link from "next/link"

import {
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar"
import { Button } from "@/components/ui/button"
import { cn } from "cn"

import { BRAND } from "./data"
import { Logo } from "./logo"
import { NavMain } from "./nav-main"
import { NavUser, type ShellUser } from "./nav-user"

/**
 * ReUI Signal's edge handle: two 0.5×2 lines at the sidebar's right edge.
 * Click toggles the sidebar; hover tilts the lines and shows the label.
 */
function SidebarRailToggle() {
  const { state, toggleSidebar } = useSidebar()
  const isExpanded = state === "expanded"
  const label = isExpanded ? "收起侧栏" : "展开侧栏"

  return (
    <Button
      variant="ghost"
      type="button"
      aria-label={label}
      onClick={toggleSidebar}
      style={{
        left: isExpanded
          ? "var(--sidebar-width)"
          : "calc(var(--sidebar-width-icon) + 16px)",
      }}
      className="group/rail fixed top-1/2 z-30 flex h-12 w-7 -translate-y-1/2 shrink-0 cursor-pointer items-center justify-start rounded-none border-0 bg-transparent p-0 pl-2 text-left font-normal outline-none transition-[left] duration-200 ease-linear hover:bg-transparent motion-reduce:transition-none active:not-aria-[haspopup]:-translate-y-1/2"
    >
      <span className="flex flex-col items-center">
        <span
          aria-hidden="true"
          className={cn(
            "block h-2 w-0.5 rounded-t-full bg-foreground/40 origin-bottom transition-[transform,background-color] duration-150 ease-reui motion-reduce:transition-none",
            isExpanded
              ? "group-hover/rail:rotate-40 group-hover/rail:bg-foreground/60"
              : "group-hover/rail:-rotate-40 group-hover/rail:bg-foreground/60"
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            "block h-2 w-0.5 rounded-b-full bg-foreground/40 origin-top transition-[transform,background-color] duration-150 ease-reui motion-reduce:transition-none",
            isExpanded
              ? "group-hover/rail:-rotate-40 group-hover/rail:bg-foreground/60"
              : "group-hover/rail:rotate-40 group-hover/rail:bg-foreground/60"
          )}
        />
      </span>
      <span
        className={cn(
          "pointer-events-none absolute left-full -ml-2 -translate-x-0.5 rounded-md border border-border bg-foreground px-2 py-0.5 text-xs font-medium whitespace-nowrap text-background opacity-0 shadow-xs shadow-black/5 transition-[transform,opacity] duration-150 ease-reui motion-reduce:transition-none",
          "group-hover/rail:translate-x-0 group-hover/rail:opacity-100"
        )}
      >
        {label}
      </span>
    </Button>
  )
}

/**
 * One desktop copy of the sidebar. The outer element carries the primitive's
 * group/state/collapsible attributes plus the 8px inset padding, so the
 * nav/footer classes resolve for the full column and the icon rail alike.
 */
function SidebarColumn({
  rail,
  hidden,
  className,
  children,
}: {
  rail: boolean
  hidden: boolean
  className: string
  children: ReactNode
}) {
  return (
    <div
      inert={hidden}
      aria-hidden={hidden || undefined}
      data-slot="sidebar"
      data-tree={rail ? "rail" : "full"}
      data-state={rail ? "collapsed" : "expanded"}
      data-collapsible={rail ? "icon" : ""}
      data-variant="inset"
      data-side="left"
      className={cn(
        // pt 额外吃掉 iOS PWA 顶部安全区（iPad 横屏状态栏），桌面 env=0 仍是 8px。
        "group h-full p-2 pt-[calc(0.5rem+env(safe-area-inset-top))] transition-opacity duration-200 motion-reduce:transition-none",
        className
      )}
    >
      <div
        data-sidebar="sidebar"
        data-slot="sidebar-inner"
        className="flex size-full flex-col bg-sidebar"
      >
        {children}
      </div>
    </div>
  )
}

// Desktop folds the way ReUI Signal does: only the column's width animates;
// both the full sidebar and the icon rail stay mounted. The full copy keeps
// its width as the clip slides over it while the rail fades in, so labels are
// never squeezed. The hidden copy is inert. On a phone the header's dropdown
// panel (MobileNav) is the navigation, so no sidebar is rendered.
export function AppSidebar({
  role = null,
  user = null,
}: {
  role?: string | null
  user?: ShellUser | null
}) {
  const { isMobile, open } = useSidebar()

  if (isMobile) return null

  const body = (
    <>
      <SidebarHeader>
        <div className="flex h-8 items-center justify-between gap-2">
          {/* The mark stays as the collapsed rail's logo; only the wordmark hides.
              size-8 makes its box the nav buttons' 32px, so the tile centres on
              the same axis as the icons below it, expanded or on the rail. */}
          <Link
            href="/"
            aria-label={BRAND.product}
            className="flex items-center gap-2 overflow-hidden"
          >
            <Logo className="size-8" />
            <span className="truncate text-sm font-semibold group-data-[collapsible=icon]:hidden">
              {BRAND.product}
            </span>
          </Link>
        </div>
      </SidebarHeader>

      {/* The nav scrolls with its scrollbar hidden (the primitive's
          no-scrollbar) and fades an edge only while content lies past it:
          shadcn's scroll-fade-y, a mask driven by this element's own scroll.
          scroll-py-10 keeps a keyboard-focused item clear of the 40px fade.
          The primitive clips the icon rail; overflow-y-auto lets it scroll
          too, while the x axis stays hidden. On the rail it also takes the
          groups' spacing, a 1px gap and a 4px inset (see nav-main.tsx), so
          the icons step evenly. */}
      <SidebarContent className="scroll-fade-y scroll-py-10 transition-[padding] duration-200 ease-linear [--scroll-fade-reveal:--spacing(8)] group-data-[collapsible=icon]:gap-px group-data-[collapsible=icon]:overflow-y-auto group-data-[collapsible=icon]:py-1">
        <NavMain role={role} />
      </SidebarContent>

      {/* The foot is held at the bottom by its own height. A slow device
          paints the account button before its photo and name have arrived:
          the foot was 28px tall, then 64, and stepped up 36px as it grew
          (seen at 20x CPU, on every page). It shows once its last node,
          the marker that ends it, is in the document, as the header's
          actions do. */}
      <SidebarFooter className="[&:not(:has(>[data-footer-end]))]:invisible">
        <NavUser user={user} />
        <span data-footer-end hidden />
      </SidebarFooter>
    </>
  )

  return (
    <div
      data-slot="sidebar-fold"
      data-variant="inset"
      data-state={open ? "expanded" : "collapsed"}
      data-fold={open ? "open" : "collapsed"}
      className="group/fold peer sticky top-0 z-10 hidden h-svh shrink-0 self-start overflow-hidden text-sidebar-foreground transition-[width] duration-200 ease-linear data-[fold=collapsed]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))] data-[fold=open]:w-(--sidebar-width) motion-reduce:transition-none md:block"
    >
      <SidebarRailToggle />
      <SidebarColumn
        rail={false}
        hidden={!open}
        className="w-(--sidebar-width) group-data-[fold=collapsed]/fold:pointer-events-none group-data-[fold=collapsed]/fold:opacity-0"
      >
        {body}
      </SidebarColumn>
      <SidebarColumn
        rail
        hidden={open}
        className="pointer-events-none absolute inset-y-0 start-0 w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)] opacity-0 group-data-[fold=collapsed]/fold:pointer-events-auto group-data-[fold=collapsed]/fold:opacity-100"
      >
        {body}
      </SidebarColumn>
    </div>
  )
}
