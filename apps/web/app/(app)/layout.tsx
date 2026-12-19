import { cookies } from "next/headers"

import { AppShell } from "@/components/app-shell/app-shell"
import {
  isSidebarOpen,
  SIDEBAR_STATE_COOKIE,
} from "@/components/app-shell/sidebar-state"
import { getSessionRole, SESSION_COOKIE } from "@/lib/auth"

// The shell mounts once, here, so the sidebar and its collapsed state survive
// navigation between Margin's pages. Every route in this group renders in its
// body, under the header.
//
// The sidebar's own cookie is read here so the server renders it collapsed or
// expanded as it was left, and a reload neither flashes nor animates it.
// `cookies()` renders every route in this group per request instead of at
// build time; see docs/DECISIONS.md.
//
// `actions` is the @actions parallel route: a page's own buttons for the
// header, before search and notifications (the Dashboard's Export).
export default async function AppLayout({
  children,
  actions,
}: LayoutProps<"/">) {
  const cookieStore = await cookies()
  const defaultOpen = isSidebarOpen(
    cookieStore.get(SIDEBAR_STATE_COOKIE)?.value
  )
  // 导航按角色过滤：服务端读会话，避免客户端再拉一次接口造成闪烁。
  const role = await getSessionRole(cookieStore.get(SESSION_COOKIE)?.value)

  return (
    <AppShell defaultOpen={defaultOpen} role={role} actions={actions}>
      {children}
    </AppShell>
  )
}
