import { NextRequest } from "next/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { proxy } from "../proxy"

function mockMe(role: string | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      json: async () => (role ? { ok: true, role } : { ok: false }),
    }))
  )
}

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
})
