import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"

/** 当前登录账号信息，个人资料 tab 只读展示用。 */
export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
    if (!user) {
      return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 })
    }
    return NextResponse.json({ ok: true, user })
  } catch {
    return NextResponse.json({ ok: false, error: "库暂时不可读" }, { status: 503 })
  }
}
