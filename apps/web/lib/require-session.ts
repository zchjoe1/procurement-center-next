import { NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { NO_STORE } from "@/lib/http-cache"

/**
 * 只读业务 GET 接口的路由级登录闸门（纵深防线，与 proxy.ts 双重校验）：
 * 未登录返回 401（带 Cache-Control: no-store），放行返回 null。
 *
 * 调用方在 handler 开头：
 *
 *   const denied = await requireSession(request)
 *   if (denied) return denied
 */
export async function requireSession(
  request: Request
): Promise<NextResponse | null> {
  const user = await getSessionUser(
    tokenFromCookie(request.headers.get("cookie"))
  )
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "未登录" },
      { status: 401, headers: { "Cache-Control": NO_STORE } }
    )
  }
  return null
}
