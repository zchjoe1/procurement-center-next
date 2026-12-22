import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { markNotificationsRead } from "@/lib/notifications"

/**
 * 标记通知已读：body { ids: string[], unread?: boolean }。
 * unread=true 用于「全部已读」后的 Undo，把对应 id 从已读集合移除。
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(
      tokenFromCookie(request.headers.get("cookie"))
    )
    if (!user) {
      return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 })
    }
    const body = (await request.json().catch(() => ({}))) as {
      ids?: unknown
      unread?: unknown
    }
    const ids = Array.isArray(body.ids)
      ? body.ids.filter((id): id is string => typeof id === "string")
      : []
    if (ids.length === 0) {
      return NextResponse.json({ ok: true })
    }
    await markNotificationsRead(user.id, ids, body.unread === true)
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json(
      { ok: false, error: "保存已读状态失败" },
      { status: 503 }
    )
  }
}
