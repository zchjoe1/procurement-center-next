import { NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { NO_STORE } from "@/lib/http-cache"

/**
 * 写操作的统一管理员闸门：未登录 401，非管理员 403，放行返回 null。
 *
 * proxy 只挡「是否登录」，role 必须在 handler 内查——否则任何登录用户
 * （viewer）都能触发同步写库。调用方在 POST 开头：
 *
 *   const denied = await requireAdmin(request)
 *   if (denied) return denied
 */
export async function requireAdmin(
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
  if (user.role !== "admin") {
    return NextResponse.json(
      { ok: false, error: "仅管理员可执行此操作" },
      { status: 403, headers: { "Cache-Control": NO_STORE } }
    )
  }
  return null
}
