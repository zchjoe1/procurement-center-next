// @vitest-environment node
import { NextRequest } from "next/server"

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * 单材料下钻查询接口：参数校验 / 口径透传 / 404·500 映射。
 * 取数 mock（route 只做编排），真实聚合由 lib/price-trend.test.ts 覆盖。
 */
const mocks = vi.hoisted(() => ({
  getPriceDrill: vi.fn(),
  requireSession: vi.fn().mockResolvedValue(null),
}))

vi.mock("@/lib/price-trend", () => ({ getPriceDrill: mocks.getPriceDrill }))
vi.mock("@/lib/require-session", () => ({ requireSession: mocks.requireSession }))

import { NO_STORE, PRIVATE_SHORT_CACHE } from "@/lib/http-cache"

import { GET } from "./route"

const req = (qs: string) =>
  new NextRequest(`http://localhost/api/price-trend/material${qs}`)

describe("/api/price-trend/material", () => {
  beforeEach(() => {
    mocks.getPriceDrill.mockReset()
    mocks.requireSession.mockResolvedValue(null)
  })

  it("缺材料名 / 空白 / 超长 → 400，不查库", async () => {
    expect((await GET(req(""))).status).toBe(400)
    expect((await GET(req("?name=%20%20"))).status).toBe(400)
    expect((await GET(req(`?name=${"x".repeat(121)}`))).status).toBe(400)
    expect(mocks.getPriceDrill).not.toHaveBeenCalled()
  })

  it("按口径查下钻并原样返回，成功响应带 PRIVATE 短缓存", async () => {
    const drill = { name: "萤石", category: "化工", currentPrice: 3250 }
    mocks.getPriceDrill.mockResolvedValue(drill)
    const res = await GET(req("?name=%20%E8%90%A4%E7%9F%B3%20&basis=net"))
    expect(res.status).toBe(200)
    expect(res.headers.get("cache-control")).toBe(PRIVATE_SHORT_CACHE)
    expect(await res.json()).toEqual(drill)
    expect(mocks.getPriceDrill).toHaveBeenCalledWith("萤石", { basis: "net" })

    // 非 net 一律按含税口径
    await GET(req("?name=%E8%90%A4%E7%9F%B3&basis=oops"))
    expect(mocks.getPriceDrill).toHaveBeenLastCalledWith("萤石", {
      basis: "tax",
    })
  })

  it("样本外 / 无成交 → 404；异常 → 500（均不缓存）", async () => {
    mocks.getPriceDrill.mockResolvedValue(null)
    const nf = await GET(req("?name=unknown"))
    expect(nf.status).toBe(404)
    expect(nf.headers.get("cache-control")).toBe(NO_STORE)
    expect((await nf.json()).ok).toBe(false)

    mocks.getPriceDrill.mockRejectedValue(new Error("db down"))
    const err = await GET(req("?name=unknown"))
    expect(err.status).toBe(500)
    expect(err.headers.get("cache-control")).toBe(NO_STORE)
    expect((await err.json()).ok).toBe(false)
  })
})
