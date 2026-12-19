import { NextRequest, NextResponse } from "next/server"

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
]

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // 静态资源、favicon、Next 内部请求直接放行。
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/images/") ||
    pathname === "/favicon.ico" ||
    /\.[a-zA-Z0-9]+$/.test(pathname)
  ) {
    return NextResponse.next()
  }
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next()
  }

  try {
    const me = await fetch(new URL("/api/auth/me", request.url), {
      headers: { cookie: request.headers.get("cookie") ?? "" },
      cache: "no-store",
    })
    const payload = (await me.json()) as { ok?: boolean; role?: string }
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
      return NextResponse.next()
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
