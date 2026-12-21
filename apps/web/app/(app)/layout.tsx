import { cookies, headers } from "next/headers"

import { AppShell } from "@/components/app-shell/app-shell"
import {
  isSidebarOpen,
  SIDEBAR_STATE_COOKIE,
} from "@/components/app-shell/sidebar-state"
import { SESSION_ROLE_HEADER } from "@/lib/session-header"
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
  // 导航按角色过滤：proxy 已在本请求验过会话并把角色放进内部请求头，
  // 这里直接读，不再查第二次库；无头时（如未走 proxy 的调用）才回退查会话。
  const requestHeaders = await headers()
  const role =
    requestHeaders.get(SESSION_ROLE_HEADER) ||
    (await getSessionRole(cookieStore.get(SESSION_COOKIE)?.value))

  return (
    <AppShell defaultOpen={defaultOpen} role={role} actions={actions}>
      {children}
    </AppShell>
  )
}
