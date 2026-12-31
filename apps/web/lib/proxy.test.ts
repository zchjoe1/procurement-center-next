import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  invalidateSessionByToken,
  invalidateSessionsForUser,
  resetProxySessionCache,
} from "./proxy-session-cache"
import { proxy } from "../proxy"

function mockMe(role: string | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      json: async () => (role ? { ok: true, role } : { ok: false }),
    }))
  )
}

beforeEach(() => resetProxySessionCache())
afterEach(() => vi.unstubAllGlobals())

function request(path: string) {
  return new NextRequest(new URL(path, "http://localhost:3000"))
}

describe("proxy role gate", () => {
  it("redirects a viewer away from the admin page", async () => {
    mockMe("viewer")
    const res = await proxy(request("/admin/users"))
    expect(res.status).toBe(307)
    expect(new URL(res.headers.get("location")!).searchParams.get("denied")).toBe(
      "admin"
    )
  })

  it("lets an admin through to the admin page", async () => {
    mockMe("admin")
    const res = await proxy(request("/admin/users"))
    expect(res.headers.get("location")).toBeNull()
  })

  it("redirects an anonymous visitor to sign-in", async () => {
    mockMe(null)
    const res = await proxy(request("/admin/users"))
    expect(new URL(res.headers.get("location")!).pathname).toBe("/sign-in")
  })

  it("does not gate normal pages by role", async () => {
    mockMe("viewer")
    const res = await proxy(request("/ledger/standards"))
    expect(res.headers.get("location")).toBeNull()
  })

  it("静态资源放行只认已知后缀，带点的业务路径不再直接放行", async () => {
    mockMe(null)
    const blocked = await proxy(request("/api/report.json"))
    expect(blocked.status).toBe(401)
    const asset = await proxy(request("/images/logo.png"))
    expect(asset.status).toBe(200)
  })

  it("/api/ 路径即使带静态资源后缀也绝不放行，防止附件/导出接口绕过登录守卫", async () => {
    mockMe(null)
    const apiPaths = [
      "/api/standards/file/spec.png",
      "/api/suppliers/visit-photo.jpg",
      "/api/ledger/export.xml",
      "/api/debug/log.txt",
      "/api/script.js",
      "/api/logo.svg",
    ]
    for (const p of apiPaths) {
      const res = await proxy(request(p))
      expect(res.status, `expected ${p} to return 401`).toBe(401)
    }

    // 非 /api/ 的真实静态资源依然放行
    for (const p of ["/service-worker.js", "/manifest.webmanifest", "/favicon.ico"]) {
      const res = await proxy(request(p))
      expect(res.status, `expected ${p} to pass through`).toBe(200)
    }
  })

  it("验过的角色通过内部请求头透传给下游，layout 不再查库", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        json: async () => ({ ok: true, role: "admin" }),
      }))
    )
    const req = new NextRequest(new URL("/ledger/standards", "http://localhost:3000"), {
      headers: { cookie: "pcn_role_header_test=1" },
    })
    const res = await proxy(req)
    expect(res.headers.get("x-middleware-request-x-pcn-role")).toBe("admin")
    expect(res.headers.get("x-middleware-override-headers")).toContain("x-pcn-role")
  })

  it("客户端伪造的角色头会被删掉/覆盖，不能骗过导航角色过滤", async () => {
    mockMe("viewer")
    const spoofed = new NextRequest(
      new URL("/ledger/standards", "http://localhost:3000"),
      { headers: { cookie: "pcn_role_spoof_test=1", "x-pcn-role": "admin" } }
    )
    const res = await proxy(spoofed)
    expect(res.headers.get("x-middleware-request-x-pcn-role")).toBe("viewer")

    // 匿名请求直接 401，且不会把伪造头带下去
    mockMe(null)
    const anon = new NextRequest(new URL("/api/standards", "http://localhost:3000"), {
      headers: { "x-pcn-role": "admin" },
    })
    const blocked = await proxy(anon)
    expect(blocked.status).toBe(401)
  })

  it("公开路径放行时也剥掉伪造的角色头", async () => {
    mockMe(null)
    const req = new NextRequest(new URL("/api/auth/me", "http://localhost:3000"), {
      headers: { "x-pcn-role": "admin" },
    })
    const res = await proxy(req)
    expect(res.status).toBe(200)
    expect(res.headers.get("x-middleware-request-x-pcn-role")).toBeNull()
  })

  it("透传已验会话的姓名/账号（中文按 URI 编码），并剥掉客户端伪造的同名头", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        json: async () => ({
          ok: true,
          role: "admin",
          name: "曾超",
          username: "zchjoe",
        }),
      }))
    )
    const req = new NextRequest(
      new URL("/ledger/standards", "http://localhost:3000"),
      {
        headers: {
          cookie: "pcn_identity_header_test=1",
          "x-pcn-user-name": encodeURIComponent("管理员"),
          "x-pcn-user-username": "admin",
        },
      }
    )
    const res = await proxy(req)
    expect(res.headers.get("x-middleware-request-x-pcn-user-name")).toBe(
      encodeURIComponent("曾超")
    )
    expect(res.headers.get("x-middleware-request-x-pcn-user-username")).toBe(
      "zchjoe"
    )
    const override = res.headers.get("x-middleware-override-headers") ?? ""
    expect(override).toContain("x-pcn-user-name")
    expect(override).toContain("x-pcn-user-username")
  })

  it("同一会话 cookie 的校验结果短缓存，第二次不再打 /api/auth/me", async () => {
    const calls = vi.fn(async () => ({ json: async () => ({ ok: true, role: "admin" }) }))
    vi.stubGlobal("fetch", calls)
    const cookie = `pcn_probe_test=1`
    const req = () =>
      new NextRequest(new URL("/ledger/standards", "http://localhost:3000"), {
        headers: { cookie },
      })
    await proxy(req())
    await proxy(req())
    expect(calls).toHaveBeenCalledTimes(1)
  })

  it("登出（POST /api/auth/logout）后 15 秒缓存立即失效，旧 cookie 不可再放行", async () => {
    let loggedIn = true
    const calls = vi.fn(async () => ({
      json: async () =>
        loggedIn
          ? { ok: true, userId: 7, role: "admin", name: "管理员", username: "admin" }
          : { ok: false },
    }))
    vi.stubGlobal("fetch", calls)
    const token = "logout-token-1"
    const cookie = `sidebar_state=true; pc_sid=${token}`

    // 首次访问命中 /api/auth/me 并写入缓存，第二次命中缓存不再 fetch。
    const first = await proxy(
      new NextRequest(new URL("/ledger/standards", "http://localhost:3000"), {
        headers: { cookie },
      })
    )
    expect(first.status).toBe(200)
    await proxy(
      new NextRequest(new URL("/ledger/standards", "http://localhost:3000"), {
        headers: { cookie },
      })
    )
    expect(calls).toHaveBeenCalledTimes(1)

    // 发起登出请求，服务端同步失效会话。
    loggedIn = false
    await proxy(
      new NextRequest(new URL("/api/auth/logout", "http://localhost:3000"), {
        method: "POST",
        headers: { cookie },
      })
    )

    // 15 秒内重放同一旧 cookie 必须重新回源校验并被拦下。
    const afterLogout = await proxy(
      new NextRequest(new URL("/api/standards", "http://localhost:3000"), {
        headers: { cookie: `pc_sid=${token}` },
      })
    )
    expect(calls).toHaveBeenCalledTimes(2)
    expect(afterLogout.status).toBe(401)
  })

  it("按 token 或用户失效缓存后，禁用/踢下线账号立即重验并被拒", async () => {
    let active = true
    const calls = vi.fn(async () => ({
      json: async () =>
        active
          ? { ok: true, userId: 42, role: "admin", name: "禁用测试", username: "dis_user" }
          : { ok: false },
    }))
    vi.stubGlobal("fetch", calls)
    const cookieA = "pc_sid=user-sess-a"
    const cookieB = "pc_sid=user-sess-b; theme=light"

    expect(
      (
        await proxy(
          new NextRequest(new URL("/admin/users", "http://localhost:3000"), {
            headers: { cookie: cookieA },
          })
        )
      ).status
    ).toBe(200)
    expect(
      (
        await proxy(
          new NextRequest(new URL("/admin/users", "http://localhost:3000"), {
            headers: { cookie: cookieB },
          })
        )
      ).status
    ).toBe(200)
    expect(calls).toHaveBeenCalledTimes(2)

    // 模拟禁用用户：按 userId/username 清空该用户所有缓存会话。
    active = false
    invalidateSessionsForUser({ userId: 42, username: "dis_user" })

    const blockedA = await proxy(
      new NextRequest(new URL("/admin/users", "http://localhost:3000"), {
        headers: { cookie: cookieA },
      })
    )
    const blockedB = await proxy(
      new NextRequest(new URL("/api/admin/users", "http://localhost:3000"), {
        headers: { cookie: cookieB },
      })
    )
    expect(calls).toHaveBeenCalledTimes(4)
    expect(new URL(blockedA.headers.get("location")!).pathname).toBe("/sign-in")
    expect(blockedB.status).toBe(401)

    // 单独按 token 失效也生效
    active = true
    expect(
      (
        await proxy(
          new NextRequest(new URL("/ledger/standards", "http://localhost:3000"), {
            headers: { cookie: cookieA },
          })
        )
      ).status
    ).toBe(200)
    active = false
    invalidateSessionByToken("user-sess-a")
    const reblocked = await proxy(
      new NextRequest(new URL("/api/standards", "http://localhost:3000"), {
        headers: { cookie: cookieA },
      })
    )
    expect(reblocked.status).toBe(401)
  })

  it("回环校验固定请求 http://127.0.0.1:PORT/api/auth/me 且禁止重定向，不采信 request.url 的协议或主机名", async () => {
    const origPort = process.env.PORT
    process.env.PORT = "4123"
    const calls = vi.fn(async () => ({
      json: async () => ({ ok: true, role: "admin" }),
    }))
    vi.stubGlobal("fetch", calls)
    try {
      const req = new NextRequest(
        new URL("/admin/users", "https://spoofed.example.com:8443"),
        { headers: { cookie: "pc_sid=loopback-check" } }
      )
      const res = await proxy(req)
      expect(res.status).toBe(200)
      expect(calls).toHaveBeenCalledTimes(1)
      const [url, init] = calls.mock.calls[0] as unknown as [string, RequestInit]
      expect(url).toBe("http://127.0.0.1:4123/api/auth/me")
      expect(init.redirect).toBe("error")
      expect(init.cache).toBe("no-store")
    } finally {
      if (origPort === undefined) delete process.env.PORT
      else process.env.PORT = origPort
    }
  })
})
