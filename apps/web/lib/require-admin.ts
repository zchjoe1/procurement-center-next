import { NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie, type SessionUser } from "@/lib/auth"
import { NO_STORE } from "@/lib/http-cache"

/**
 * 写操作的统一管理员闸门（单次查库并带出操作者，避免路由层重复查 session）：
 * 未登录返回 401，非管理员返回 403，通过返回 `{ ok: true, user }`。
 */
export async function requireAdminUser(
  request: Request
): Promise<
  | { ok: true; user: SessionUser }
  | { ok: false; response: NextResponse }
> {
  const user = await getSessionUser(
    tokenFromCookie(request.headers.get("cookie"))
  )
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "未登录" },
        { status: 401, headers: { "Cache-Control": NO_STORE } }
      ),
    }
  }
  if (user.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "仅管理员可执行此操作" },
        { status: 403, headers: { "Cache-Control": NO_STORE } }
      ),
    }
  }
  return { ok: true, user }
}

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
  const res = await requireAdminUser(request)
  return res.ok ? null : res.response
}
