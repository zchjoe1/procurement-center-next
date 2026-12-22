import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { getNotificationsForUser } from "@/lib/notifications"

/** 当前登录账号的顶栏通知（真实业务状态，见 lib/notifications.ts）。 */
export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(
      tokenFromCookie(request.headers.get("cookie"))
    )
    if (!user) {
      return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 })
    }
    const items = await getNotificationsForUser(user.username)
    return NextResponse.json(
      { ok: true, items },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch {
    return NextResponse.json(
      { ok: false, error: "库暂时不可读" },
      { status: 503 }
    )
  }
}
