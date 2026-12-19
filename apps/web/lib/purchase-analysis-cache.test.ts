import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * getPurchaseAnalysis 的缓存壳行为：25 万行发票的聚合很重，必须验证
 * ① 同键命中不重复查库 ② 不同年份各自查 ③ 同步失效后重查。
 * 只验缓存壳，取数口径由既有测试与生产对账覆盖。
 */
const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
}))

vi.mock("./db", () => ({
  prisma: { $queryRawUnsafe: mocks.queryRaw },
}))

import { getPurchaseAnalysis, invalidatePurchaseAnalysis } from "./purchase-analysis"

// 计算体有 8 组查询；这里让每组都返回空，专注数「有没有查」。
function emptyRows() {
  return [] as unknown[]
}

beforeEach(() => {
  mocks.queryRaw.mockReset()
  mocks.queryRaw.mockResolvedValue(emptyRows())
  invalidatePurchaseAnalysis()
})

describe("采购分析取数缓存", () => {
  it("同键连续两次只查一次库（命中 5min TTL）", async () => {
    await getPurchaseAnalysis("2026")
    const first = mocks.queryRaw.mock.calls.length
    expect(first).toBeGreaterThan(0)
    await getPurchaseAnalysis("2026")
    expect(mocks.queryRaw.mock.calls.length).toBe(first) // 命中：查询数不增
  })

  it("不同年份各自查一次，不串缓存", async () => {
    await getPurchaseAnalysis("2025")
    const after2025 = mocks.queryRaw.mock.calls.length
    await getPurchaseAnalysis("2026")
    expect(mocks.queryRaw.mock.calls.length).toBeGreaterThan(after2025)
  })

  it("同步失效后重新查库（改了数据报表能刷新）", async () => {
    await getPurchaseAnalysis("2026")
    const first = mocks.queryRaw.mock.calls.length
    invalidatePurchaseAnalysis()
    await getPurchaseAnalysis("2026")
    expect(mocks.queryRaw.mock.calls.length).toBeGreaterThan(first)
  })
})
