// @vitest-environment node
import { NextRequest, NextResponse } from "next/server"

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * 恢复默认盯盘清单接口：管理员闸门 + lib 结果透传。
 */
const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  reset: vi.fn(),
}))

vi.mock("@/lib/require-admin", () => ({ requireAdmin: mocks.requireAdmin }))
vi.mock("@/lib/price-trend", () => ({ resetWatchlist: mocks.reset }))

import { POST } from "./route"

function req(): NextRequest {
  return new NextRequest("http://localhost/api/price-trend/watchlist/reset", {
    method: "POST",
  })
}

describe("/api/price-trend/watchlist/reset", () => {
  beforeEach(() => {
    mocks.requireAdmin.mockReset()
    mocks.reset.mockReset()
    mocks.requireAdmin.mockResolvedValue(null)
    mocks.reset.mockResolvedValue({ ok: true, names: [] })
  })

  it("未登录 / 非管理员由 requireAdmin 拦下", async () => {
    mocks.requireAdmin.mockResolvedValue(
      NextResponse.json(
        { ok: false, error: "仅管理员可执行此操作" },
        { status: 403 }
      )
    )
    const res = await POST(req())
    expect(res.status).toBe(403)
    expect(mocks.reset).not.toHaveBeenCalled()
  })

  it("成功清空自定义清单返回 ok", async () => {
    const res = await POST(req())
    expect(res.status).toBe(200)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.json()).toEqual({ ok: true })
    expect(mocks.reset).toHaveBeenCalledTimes(1)
  })

  it("lib 抛错 / 返回失败时给 500 或透传错误", async () => {
    mocks.reset.mockRejectedValueOnce(new Error("db down"))
    expect((await POST(req())).status).toBe(500)

    mocks.reset.mockResolvedValueOnce({
      ok: false,
      error: "价格趋势数据暂不可用",
      status: 503,
    })
    const res = await POST(req())
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({
      ok: false,
      error: "价格趋势数据暂不可用",
    })
  })
})
