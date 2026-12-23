import { NextRequest, NextResponse } from "next/server"

import { SESSION_COOKIE, logout, tokenFromCookie } from "@/lib/auth"
import { NO_STORE } from "@/lib/http-cache"

/** 退出登录：删库里的会话行 + 清浏览器 cookie。 */
export async function POST(request: NextRequest) {
  try {
    await logout(tokenFromCookie(request.headers.get("cookie")))
  } catch {
    // 即使删会话失败也要清 cookie：否则用户会卡在「点了退出还是登录态」。
  }

  const res = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": NO_STORE } }
  )
  res.cookies.set({ name: SESSION_COOKIE, value: "", path: "/", maxAge: 0 })
  return res
}
