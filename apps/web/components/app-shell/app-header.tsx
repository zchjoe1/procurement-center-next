"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"

import {
  ReportsTabs,
  ReportsTabsInline,
} from "@/features/reports-preview/reports-tabs"
import {
  ProcurementTabs,
  ProcurementTabsInline,
} from "@/features/purchase-analysis/procurement-tabs"
import {
  SupplierTabs,
  SupplierTabsInline,
} from "@/features/supplier-preview/supplier-tabs"
import { cn } from "cn"

import { BRAND, findNavEntry } from "./data"
import { Logo } from "./logo"
import { MobileNav } from "./mobile-nav"
import type { ShellUser } from "./nav-user"
import { NotificationsMenu } from "./notifications-menu"
import type { Notification } from "./notifications-data"
import { SearchMenu } from "./search-menu"

// App Shell 17's canvas header with the chat controls taken out: the section
// and page from the nav config, after the brand on a phone. The desktop
// sidebar is toggled by its edge handle (AppSidebar), not from the header.
// Below md the sidebar becomes a dropdown panel
// under this header (MobileNav), so the header leads with the brand at home;
// desktop keeps the existing inset panel and top bar.
//
// Desktop: the panel is a card inset 8px from the viewport (md:m-2 on the
// inset, app-shell.tsx) and scrolls in its own box, so the sticky header
// stops at that box's top — 8px below the browser chrome — and the gutter
// shows the page behind it. The header is Signal's near-solid glass:
// background/95 with a backdrop-blur-sm, separated from the page by its thin
// bottom border (/60). 2026-12-18 老板定点单：去掉原来 /70 + blur-md + 底部
// 24px 渐变（scroll-shade-under）。Mobile keeps the same glass bar sticky at
// the top of the document with no border.
//
// Search and notifications sit at the end of the row, from ReUI App Shell 12's
// site header with its classes: muted icons that turn foreground on hover,
// press or while their dialog or popover is open. Desktop only — on phones
// (max-md) both moved into the top of the MobileNav panel (2026-12-18).
// Settings lives in the account menu (nav-user.tsx); the header has no
// button of its own for it.
//
// Before them, `actions`: the page's own buttons from the @actions parallel
// route (the Dashboard's Export), outside the icon group so they keep their
// own look rather than its muted icons.
export function AppHeader({
  actions,
  role = null,
  user = null,
  notifications,
  notifNow,
}: {
  actions?: ReactNode
  role?: string | null
  user?: ShellUser | null
  /** 顶栏铃铛的真实通知（服务端预取）。 */
  notifications?: Notification[]
  /** 通知相对时间基准毫秒。 */
  notifNow?: number
}) {
  const pathname = usePathname()
  const entry = findNavEntry(pathname)
  // 报表中心的日报/周报页签放在顶栏正中间，和 Mesh 白板顶部
  // Board/Outline/Comments/Activity 的位置一致：左边包屑、右边操作不动。
  const isReports = pathname.startsWith("/reports")
  const isSuppliers = pathname.startsWith("/ledger/suppliers")
  const isProcurement = pathname.startsWith("/analysis/procurement")

  return (
    <>
      <div className="sticky top-0 z-30 shrink-0">
        {/* iOS PWA 全屏 standalone（viewport-fit=cover）下内容会伸到状态栏下：
            header 自身吃掉 safe-area 顶部安全区，sticky 时也保持在状态栏下方。 */}
        <header className="relative flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center gap-2 bg-background/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-sm md:h-[calc(3rem+env(safe-area-inset-top))] md:border-b md:border-border/60">
          <Link
            href="/"
            aria-label={BRAND.product}
            className="flex shrink-0 items-center gap-2 md:hidden"
          >
            <Logo className="size-8" />
            <span
              className={cn(
                "min-w-0 truncate text-base font-semibold tracking-tight text-foreground",
                (isReports || isSuppliers || isProcurement) && "max-md:hidden"
              )}
            >
              {pathname === "/" || !entry ? BRAND.product : entry.item.title}
            </span>
          </Link>
          {/* On a phone the reports/suppliers pages trade the brand word for
              their tabs in this same row: the mark alone stays on the left,
              the grey-track pills (2-char short names) sit next to it, and the
              menu stays at the right. Other pages keep the brand word. */}
          {isReports ? (
            <div className="min-w-0 lg:hidden">
              <ReportsTabsInline />
            </div>
          ) : null}
          {isSuppliers ? (
            <div className="min-w-0 lg:hidden">
              <SupplierTabsInline />
            </div>
          ) : null}
          {isProcurement ? (
            <div className="min-w-0 lg:hidden">
              <ProcurementTabsInline />
            </div>
          ) : null}
          {isReports ? (
            <div className="pointer-events-auto absolute left-1/2 hidden -translate-x-1/2 lg:block">
              <ReportsTabs />
            </div>
          ) : null}
          {isSuppliers ? (
            <div className="pointer-events-auto absolute left-1/2 hidden -translate-x-1/2 lg:block">
              <SupplierTabs />
            </div>
          ) : null}
          {isProcurement ? (
            <div className="pointer-events-auto absolute left-1/2 hidden -translate-x-1/2 lg:block">
              <ProcurementTabs />
            </div>
          ) : null}
          <Breadcrumb className="min-w-0 max-md:hidden">
            <BreadcrumbList className="flex-nowrap" data-header-breadcrumb="">
              {entry ? (
                <>
                  <BreadcrumbItem className="hidden shrink-0 md:inline-flex">
                    {entry.group.label}
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden md:block" />
                  <BreadcrumbItem className="min-w-0">
                    <BreadcrumbPage className="truncate">
                      {entry.item.title}
                    </BreadcrumbPage>
                  </BreadcrumbItem>
                </>
              ) : (
                <BreadcrumbItem>
                  <BreadcrumbPage>{BRAND.product}</BreadcrumbPage>
                </BreadcrumbItem>
              )}
            </BreadcrumbList>
          </Breadcrumb>
          {/* Pushed to the right edge by its own width, so it shows only once it
              is whole. On a slow device the browser paints before search and
              notifications have arrived, and a page's actions then moved left
              when they landed: Controls' three went 144px at 20x CPU. The group
              sits those frames out until its last node, the marker that ends it,
              is in the document, as the sign-in header's does. */}
          <div className="ml-auto flex shrink-0 items-center gap-2 [&:not(:has(>[data-header-end]))]:invisible">
            {actions}
            {/* 手机端这两个入口已移进导航面板顶部（mobile-nav.tsx），这里只留桌面端。 */}
            <div className="flex items-center gap-2 text-muted-foreground max-md:hidden [&_button_svg]:text-muted-foreground [&_button:active_svg]:text-foreground! [&_button:hover>span>svg]:text-foreground! [&_button:hover>svg]:text-foreground! [&_button[aria-expanded=true]_svg]:text-foreground! [&_button[data-popup-open]_svg]:text-foreground!">
              <SearchMenu />
              <NotificationsMenu
                notifications={notifications}
                nowMs={notifNow}
              />
            </div>
            <MobileNav
              role={role}
              user={user}
              notifications={notifications}
              notifNow={notifNow}
            />
            <span data-header-end hidden />
          </div>
        </header>
      </div>
    </>
  )
}
