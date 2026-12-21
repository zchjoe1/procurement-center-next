import { NextRequest, NextResponse } from "next/server"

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
 * 会话校验结果短缓存：一次文档请求只做一次内部 fetch，连续导航/静态接口
 * 复用 15 秒内的结果，避免每次请求都多一跳 /api/auth/me。
 * 只缓存「已登录」结果；cookie 变化（重新登录/退出）自然换 key，换代最迟 15s。
 */
const SESSION_CACHE_TTL_MS = 15_000
const SESSION_CACHE_MAX = 500
type SessionProfile = {
  role?: string | null
  name?: string
  username?: string
}
type SessionCacheEntry = SessionProfile & { expiresAt: number }
const sessionCache = new Map<string, SessionCacheEntry>()

/**
 * 放行并把（已验过的）角色与账号显示信息写进下游请求头。
 * ⛔ 先删掉客户端自带的同名头，防伪造管理员角色/用户名骗过导航过滤与侧栏显示。
 * 姓名/账号可能含中文：HTTP 头只能放 ASCII，按 encodeURIComponent 编码。
 */
function passThrough(request: NextRequest, profile?: SessionProfile) {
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
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/images/") ||
    pathname === "/favicon.ico" ||
    STATIC_ASSET_RE.test(pathname)
  ) {
    return passThrough(request)
  }
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return passThrough(request)
  }

  try {
    const cookie = request.headers.get("cookie") ?? ""
    const now = Date.now()
    const cached = cookie ? sessionCache.get(cookie) : undefined
    let payload: {
      ok?: boolean
      role?: string | null
      name?: string
      username?: string
    }
    if (cached && cached.expiresAt > now) {
      payload = {
        ok: true,
        role: cached.role,
        name: cached.name,
        username: cached.username,
      }
    } else {
      const me = await fetch(new URL("/api/auth/me", request.url), {
        headers: { cookie },
        cache: "no-store",
      })
      payload = (await me.json()) as typeof payload
      if (payload.ok && cookie) {
        if (sessionCache.size >= SESSION_CACHE_MAX) sessionCache.clear()
        sessionCache.set(cookie, {
          role: payload.role,
          name: payload.name,
          username: payload.username,
          expiresAt: now + SESSION_CACHE_TTL_MS,
        })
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
      { status: 401 }
    )
  }

  const login = new URL("/sign-in", request.url)
  login.searchParams.set("next", pathname)
  return NextResponse.redirect(login)
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}
