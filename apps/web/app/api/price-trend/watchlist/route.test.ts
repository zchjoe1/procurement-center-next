// @vitest-environment node
import { NextRequest, NextResponse } from "next/server"

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * 盯盘清单写接口：管理员闸门 / JSON 校验 / 库结果映射。
 * 鉴权与取数都 mock（route 只做编排），真实写库行为由 lib/price-trend.test.ts 覆盖。
 */
const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  add: vi.fn(),
  remove: vi.fn(),
}))

vi.mock("@/lib/require-admin", () => ({ requireAdmin: mocks.requireAdmin }))
vi.mock("@/lib/price-trend", () => ({
  addWatchMaterial: mocks.add,
  removeWatchMaterial: mocks.remove,
}))

import { DELETE, POST } from "./route"

function req(method: string, body?: unknown): NextRequest {
  return new NextRequest("http://localhost/api/price-trend/watchlist", {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

describe("/api/price-trend/watchlist", () => {
  beforeEach(() => {
    mocks.requireAdmin.mockReset()
    mocks.add.mockReset()
    mocks.remove.mockReset()
    mocks.requireAdmin.mockResolvedValue(null)
  })

  it("未登录 / 非管理员由 requireAdmin 拦下", async () => {
    mocks.requireAdmin.mockResolvedValue(
      NextResponse.json({ ok: false, error: "仅管理员可执行此操作" }, { status: 403 })
    )
    const res = await POST(req("POST", { name: "盘条H08A" }))
    expect(res.status).toBe(403)
    expect(mocks.add).not.toHaveBeenCalled()

    const del = await DELETE(req("DELETE", { name: "盘条H08A" }))
    expect(del.status).toBe(403)
    expect(mocks.remove).not.toHaveBeenCalled()
  })

  it("body 缺材料名或不是字符串 → 400", async () => {
    expect((await POST(req("POST", {}))).status).toBe(400)
    expect((await POST(req("POST", { name: "   " }))).status).toBe(400)
    expect((await POST(req("POST", { name: 123 }))).status).toBe(400)
    const bad = new NextRequest("http://localhost/api/price-trend/watchlist", {
      method: "POST",
      body: "not-json",
    })
    expect((await POST(bad)).status).toBe(400)
    expect((await DELETE(req("DELETE", null))).status).toBe(400)
  })

  it("转发给 lib 并透传成功清单 / 错误状态", async () => {
    mocks.add.mockResolvedValue({ ok: true, names: ["盘条H08A"] })
    const added = await POST(req("POST", { name: " 盘条H08A " }))
    expect(added.status).toBe(200)
    expect(await added.json()).toEqual({ ok: true, names: ["盘条H08A"] })
    expect(mocks.add).toHaveBeenCalledWith("盘条H08A")

    mocks.remove.mockResolvedValue({ ok: true, names: [] })
    const removed = await DELETE(req("DELETE", { name: "盘条H08A" }))
    expect(removed.status).toBe(200)
    expect(await removed.json()).toEqual({ ok: true, names: [] })
    expect(mocks.remove).toHaveBeenCalledWith("盘条H08A")

    mocks.add.mockResolvedValue({
      ok: false,
      error: "材料不在指数样本内（仅吨计价材料可盯盘）",
      status: 400,
    })
    const rejected = await POST(req("POST", { name: "非样本料" }))
    expect(rejected.status).toBe(400)
    expect((await rejected.json()).error).toContain("不在指数样本内")
  })

  it("lib 抛异常时返回 500，不泄露内部错误", async () => {
    mocks.add.mockRejectedValue(new Error("SQLITE_BUSY: database is locked"))
    const res = await POST(req("POST", { name: "盘条H08A" }))
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.ok).toBe(false)
    expect(body.error).not.toContain("SQLITE")

    mocks.remove.mockRejectedValue(new Error("boom"))
    const del = await DELETE(req("DELETE", { name: "盘条H08A" }))
    expect(del.status).toBe(500)
  })
})
