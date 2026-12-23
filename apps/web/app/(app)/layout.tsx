import { cookies, headers } from "next/headers"

import { AppShell } from "@/components/app-shell/app-shell"
import {
  isSidebarOpen,
  SIDEBAR_STATE_COOKIE,
} from "@/components/app-shell/sidebar-state"
import { readSessionProfile } from "@/lib/session-header"
import { getSessionUser, SESSION_COOKIE } from "@/lib/auth"
import { getNotificationsSnapshotForUser } from "@/lib/notifications"
import type { Notification } from "@/components/app-shell/notifications-data"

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
  // 导航按角色过滤、侧栏显示真实登录者：proxy 已在本请求验过会话并把角色与
  // 姓名/账号放进内部请求头，这里直接读，不再查第二次库；无头时（如未走 proxy
  // 的调用）才回退查会话。
  const requestHeaders = await headers()
  const fromProxy = readSessionProfile((name) => requestHeaders.get(name))
  let sessionUser: { name: string; username: string; role: string } | null = null
  if (fromProxy.role || fromProxy.name || fromProxy.username) {
    sessionUser = {
      name: fromProxy.name,
      username: fromProxy.username,
      role: fromProxy.role ?? "",
    }
  } else {
    const fallback = await getSessionUser(cookieStore.get(SESSION_COOKIE)?.value)
    if (fallback) {
      sessionUser = {
        name: fallback.name,
        username: fallback.username,
        role: fallback.role,
      }
    }
  }
  const role = sessionUser?.role || null

  // 顶栏铃铛的真实通知（调度异常/资质到期/未绑工号）：服务端取一次，避免首屏后再闪出角标。
  let notifications: Notification[] = []
  let notifNow: number | undefined
  try {
    if (sessionUser?.username) {
      const snapshot = await getNotificationsSnapshotForUser(
        sessionUser.username
      )
      notifications = snapshot.items
      notifNow = snapshot.nowMs
    }
  } catch {
    notifications = []
  }

  return (
    <AppShell
      defaultOpen={defaultOpen}
      role={role}
      user={sessionUser}
      notifications={notifications}
      notifNow={notifNow}
      actions={actions}
    >
      {children}
    </AppShell>
  )
}
