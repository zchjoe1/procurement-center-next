"use client"

import type { CSSProperties, ReactNode } from "react"

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

import { useScrollRestore } from "@/hooks/use-scroll-restore"

import { AppHeader } from "./app-header"
import type { Notification } from "./notifications-data"
import { AppSidebar } from "./app-sidebar"
import type { ShellUser } from "./nav-user"
import { SIDEBAR_LOOK } from "./sidebar-look"

// The shell of ReUI Signal's inset skeleton: the sidebar is the primitive's
// inset variant, and the content panel is a raised card from md up, where the
// primitive's own inset classes apply. On a phone neither side keeps that
// chrome: the panel fills the viewport with no margin, radius or shadow, so
// the page is not wrapped in shell on shell.
// app/(app)/layout.tsx mounts it once, so the sidebar's state survives
// navigation, and passes the state its cookie saved, so it survives a reload
// too.
const SHELL_STYLE = { "--sidebar-width": "260px" } as CSSProperties

export function AppShell({
  defaultOpen,
  role,
  user = null,
  notifications,
  notifNow,
  actions,
  children,
}: {
  /** The desktop sidebar's state on load, from its cookie. */
  defaultOpen: boolean
  /** 当前用户角色，供导航按角色过滤管理入口。 */
  role?: string | null
  /** 当前登录账号（姓名/账号/角色），侧栏与手机导航显示真实登录者。 */
  user?: ShellUser | null
  /** 顶栏铃铛的真实通知（服务端预取；未传时组件回退模板演示数据）。 */
  notifications?: Notification[]
  /** 通知相对时间的基准毫秒（服务端渲染与客户端首帧一致，避免 hydration 偏差）。 */
  notifNow?: number
  /** The page's own header buttons, from the @actions parallel route. */
  actions?: ReactNode
  children: ReactNode
}) {
  const scrollerRef = useScrollRestore<HTMLDivElement>()
  return (
    // Two scroll models, split at md (2026-12-18 老板拍板的混合方案):
    // - Phones (< md): ReUI app-shell-1's model, the wrapper keeps only
    //   min-h-svh and the document scrolls. iOS Safari collapses its floating
    //   bottom bar only while the document scrolls — inside a fixed h-svh
    //   panel with its own overflow-y-auto it stays expanded, and its
    //   translucent backdrop then reads as a band across the foot of the page.
    // - Desktop (md+): Signal's model, the wrapper is h-svh and clipped, and
    //   the panel scrolls in its own box (md:overflow-y-auto below). The
    //   header's sticky then resolves against that box, which sits 8px inside
    //   the viewport (md:m-2 on the inset), so the rolled page never meets
    //   the browser's toolbar edge.
    <SidebarProvider
      defaultOpen={defaultOpen}
      style={SHELL_STYLE}
      className={`${SIDEBAR_LOOK} md:h-svh md:overflow-hidden`}
    >
      <AppSidebar role={role} user={user} />
      {/* One surface at every width: the page is white, the cards are white,
          and a card is told apart by its border, not by a tint behind it. From
          md up the panel is the raised inset card, inset 8px from the viewport
          on the top, right and foot (m-2 ml-0), the 8px gutter showing the
          page's background. overflow-clip keeps the panel's radius clipping
          its content without becoming a scroll container of its own. */}
      <SidebarInset className="flex min-w-0 flex-col overflow-clip bg-background md:m-2 md:ml-0! md:ring-1 md:ring-border md:shadow-[0_1px_3px_0_rgba(0,0,0,0.08)]! md:dark:shadow-[0_1px_3px_0_rgba(0,0,0,0.35)]!">
        {/* Phones: the document scrolls (app-shell-1). From md up this div
            is the scroller itself: the panel is h-svh minus its 8px gutters
            and the page scrolls inside it. The header stays the page's glass
            edge — sticky resolves against the nearest scrollport — and the
            40px gradient stays pinned to the foot, shown only while there is
            more below (scroll-shade-end in globals.css, whose scroll timeline
            reads this box's scroll from md up and the document's below it).
            Not shadcn's scroll-fade-y: a mask on the scroller makes Chrome
            drop the header's backdrop blur, which is why ai-chat-12 fades its
            transcript with an overlay too. -mt-10 keeps the overlay out of
            the layout. Focus scroll padding: on html for the document, on
            this box from md up (scroll-pt-16 / scroll-pb-10 mirror the html
            values for the 48px sticky header and the 40px foot shade). */}
        {/* md:[scrollbar-gutter:stable]：始终预留滚动条槽位，非悬浮滚动条
            （Windows Chrome / Mac“总是显示滚动条”）下切页时滚动条有无
            不再改变顶栏宽度，居中 tab 组不会左右跳 7–8px。 */}
        <div
          ref={scrollerRef}
          className="flex flex-1 flex-col md:min-h-0 md:overflow-y-auto md:overflow-x-clip md:overscroll-x-none md:scroll-pt-16 md:scroll-pb-10 md:[scrollbar-gutter:stable]"
        >
          <AppHeader
            actions={actions}
            role={role}
            user={user}
            notifications={notifications}
            notifNow={notifNow}
          />
          <div className="flex flex-1 flex-col p-4">{children}</div>
          {/* Hidden on a phone: iOS Safari's floating address bar sits over the
              very bottom edge and blurs whatever is under it, so the shade there
              only reads as haze on the content. From md up it keeps its job. */}
          <div
            aria-hidden="true"
            className="pointer-events-none sticky bottom-0 -mt-10 hidden h-10 shrink-0 scroll-shade-end bg-linear-to-t from-background to-transparent md:block"
          />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
