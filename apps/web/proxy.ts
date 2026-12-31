import { NextRequest, NextResponse } from "next/server"

import {
  getCachedSession,
  invalidateSessionByCookie,
  setCachedSession,
} from "@/lib/proxy-session-cache"
import {
  SESSION_NAME_HEADER,
  SESSION_ROLE_HEADER,
  SESSION_USERNAME_HEADER,
  SESSION_HEADERS,
} from "@/lib/session-header"

/**
 * 登录守卫（Next 16 的 proxy，即旧 middleware）。
 * 未登录访问业务页 → 跳 /sign-in；非管理员访问 /admin/* → 跳业务首页。
 * 放行登录页、登录接口、静态资源。会话校验走同域 /api/auth/me（带 role）。
 */
const PUBLIC_PATHS = [
  "/sign-in",
  "/sign-up",
  // 健康检查必须匿名：pcn 就绪探测、容器 HEALTHCHECK 都不带会话。
  "/api/health",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/me",
  "/api/auth/register",
  "/api/auth/forgot-password",
]

/** 只放行真正的静态资源后缀；不用宽泛的「含点就放行」，避免带后缀的业务路径绕过门禁。 */
const STATIC_ASSET_RE =
  /\.(?:ico|png|jpe?g|gif|svg|webp|avif|css|js|mjs|map|txt|xml|woff2?|ttf|otf|eot|webmanifest)$/i

/**
 * 固定回环到本机监听端口，彻底解耦 request.url（避免 HTTPS 反代下误用 https 回环
 * 或未来误开 trustHostHeader 时引入 Host 伪造 / SSRF）。
 */
function internalAuthMeUrl(): string {
  const rawPort = (process.env.PORT ?? "").trim()
  const port = /^\d+$/.test(rawPort) ? rawPort : "3000"
  return `http://127.0.0.1:${port}/api/auth/me`
}

/**
 * 放行并把（已验过的）角色与账号显示信息写进下游请求头。
 * ⛔ 先删掉客户端自带的同名头，防伪造管理员角色/用户名骗过导航过滤与侧栏显示。
 * 姓名/账号可能含中文：HTTP 头只能放 ASCII，按 encodeURIComponent 编码。
 */
function passThrough(
  request: NextRequest,
  profile?: { role?: string | null; name?: string; username?: string }
) {
  const headers = new Headers(request.headers)
  for (const name of SESSION_HEADERS) headers.delete(name)
  if (profile?.role) headers.set(SESSION_ROLE_HEADER, profile.role)
  if (profile?.name) {
    headers.set(SESSION_NAME_HEADER, encodeURIComponent(profile.name))
  }
  if (profile?.username) {
    headers.set(SESSION_USERNAME_HEADER, encodeURIComponent(profile.username))
  }
  return NextResponse.next({ request: { headers } })
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // 静态资源、favicon、Next 内部请求直接放行。
  // ⛔ /api/* 绝不按静态后缀放行：避免带文件后缀的接口路径（如 /api/xxx/a.png）绕过登录守卫。
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/images/") ||
    pathname === "/favicon.ico" ||
    (!pathname.startsWith("/api/") && STATIC_ASSET_RE.test(pathname))
  ) {
    return passThrough(request)
  }
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    // 登出请求立即使同会话的 15s proxy 缓存失效，防止旧 cookie 在 TTL 内继续放行。
    if (pathname === "/api/auth/logout" && request.method === "POST") {
      invalidateSessionByCookie(request.headers.get("cookie"))
    }
    return passThrough(request)
  }

  try {
    const cookie = request.headers.get("cookie") ?? ""
    const now = Date.now()
    const cached = cookie ? getCachedSession(cookie, now) : undefined
    let payload: {
      ok?: boolean
      userId?: number
      role?: string | null
      name?: string
      username?: string
    }
    if (cached) {
      payload = {
        ok: true,
        userId: cached.userId,
        role: cached.role,
        name: cached.name,
        username: cached.username,
      }
    } else {
      const me = await fetch(internalAuthMeUrl(), {
        headers: { cookie },
        cache: "no-store",
        redirect: "error",
      })
      payload = (await me.json()) as typeof payload
      if (payload.ok && cookie) {
        setCachedSession(
          cookie,
          {
            userId: payload.userId,
            role: payload.role,
            name: payload.name,
            username: payload.username,
          },
          now
        )
      } else if (cookie) {
        invalidateSessionByCookie(cookie)
      }
    }
    if (payload.ok) {
      // 管理页只放管理员：后端 API 虽已查 role，前端这层提前挡住，
      // 免得普通用户看到入口、打开页面后才吃一个 403。
      // 「系统设置」整页也归 admin：调度/通道配置不对普通用户开放。
      const adminOnly =
        pathname.startsWith("/admin/") ||
        pathname === "/ledger/controls" ||
        pathname.startsWith("/ledger/controls/");
      if (adminOnly && payload.role !== "admin") {
        const home = new URL("/", request.url)
        home.searchParams.set("denied", "admin")
        return NextResponse.redirect(home)
      }
      return passThrough(request, {
        role: payload.role,
        name: payload.name,
        username: payload.username,
      })
    }
  } catch {
    // 校验失败按未登录处理。
  }

  // 未登录：页面跳登录页（对人友好），API 返回 401 JSON —— 外部调用方
  // （健康探测、脚本、将来的对端系统）拿到一坨 HTML 登录页会很难排查。
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { ok: false, error: "未登录" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    )
  }

  const login = new URL("/sign-in", request.url)
  login.searchParams.set("next", pathname)
  return NextResponse.redirect(login)
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}
