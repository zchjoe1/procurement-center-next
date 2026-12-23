import { NextRequest, NextResponse } from "next/server"

import { SESSION_COOKIE, login } from "@/lib/auth"
import { clientIp } from "@/lib/client-ip"
import { NO_STORE } from "@/lib/http-cache"
import {
  clearFailures,
  lockedSeconds,
  recordFailure,
  throttleKey,
} from "@/lib/login-throttle"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const

/** 账号密码登录：验口令 + 写会话 + 下发 HttpOnly cookie，全在本进程内完成。 */
export async function POST(request: NextRequest) {
  let body: { username?: string; password?: string }
  try {
    body = (await request.json()) as { username?: string; password?: string }
  } catch {
    return NextResponse.json(
      { error: "请求格式错误" },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }

  const username = String(body?.username ?? "").trim()
  const password = String(body?.password ?? "")
  if (!username || !password) {
    return NextResponse.json(
      { ok: false, error: "请输入用户名和密码" },
      { headers: NO_STORE_HEADERS }
    )
  }

  // 限速：同一 (用户名, IP) 连错 5 次锁 5 分钟，之后翻倍；锁定期间 429。
  // ⛔ 提示语不区分「账号不存在 / 密码错 / 已锁定」，避免用户枚举。
  // ⛔ X-Forwarded-For / X-Real-IP 客户端可伪造，不能直接当 key；只有明确
  //    配置了可信反代（AUTH_TRUST_PROXY=1）才采用，否则统一按 "direct"。
  const key = throttleKey(username, clientIp(request))
  const wait = lockedSeconds(key)
  if (wait > 0) {
    return NextResponse.json(
      { ok: false, error: "尝试次数过多，请稍后再试", retryAfter: wait },
      { status: 429, headers: { "Retry-After": String(wait), "Cache-Control": NO_STORE } }
    )
  }

  try {
    const result = await login(username, password, clientIp(request))
    if (!result.ok) {
      recordFailure(key)
      return NextResponse.json(result, {
        status: result.reason === "pending" || result.reason === "disabled" ? 403 : 200,
        headers: NO_STORE_HEADERS,
      })
    }

    clearFailures(key)
    const res = NextResponse.json(
      { ok: true, name: result.name },
      { headers: NO_STORE_HEADERS }
    )
    res.cookies.set({
      name: SESSION_COOKIE,
      value: result.token,
      httpOnly: true,
      sameSite: "lax",
      // 生产是 http 局域网访问，开 secure 浏览器会直接丢 cookie。
      secure: false,
      path: "/",
      expires: result.expiresAt,
    })
    return res
  } catch (error) {
    console.error("登录异常", error)
    return NextResponse.json(
      { ok: false, error: "登录失败，请稍后重试" },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
