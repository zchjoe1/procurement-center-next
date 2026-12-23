// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  cachedHomeQuery,
  HOME_CACHE_TTL_MS,
  invalidateHomeCaches,
  invalidateHomeInventoryCaches,
  invalidateHomeInvoiceCaches,
} from "./home-cache"

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date("2026-12-23T12:00:00Z"))
  invalidateHomeCaches()
})

afterEach(() => {
  invalidateHomeCaches()
  vi.useRealTimers()
})

describe("home-cache（首页聚合进程内缓存）", () => {
  it("5 分钟内命中缓存，过期后重新计算", async () => {
    let seq = 0
    const compute = vi.fn(async () => ({ seq: ++seq }))

    const first = await cachedHomeQuery("home-kpi", compute)
    const second = await cachedHomeQuery("home-kpi", compute)
    expect(first).toEqual({ seq: 1 })
    expect(second).toBe(first)
    expect(compute).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(HOME_CACHE_TTL_MS + 1)
    const third = await cachedHomeQuery("home-kpi", compute)
    expect(third).toEqual({ seq: 2 })
    expect(compute).toHaveBeenCalledTimes(2)
  })

  it("并发冷启动请求去重，只跑一次底层聚合", async () => {
    let resolveCompute!: (value: string) => void
    const compute = vi.fn(
      () => new Promise<string>((resolve) => { resolveCompute = resolve })
    )

    const p1 = cachedHomeQuery("home-procurement-trend", compute)
    const p2 = cachedHomeQuery("home-procurement-trend", compute)
    expect(compute).toHaveBeenCalledTimes(1)

    resolveCompute("fresh")
    await expect(Promise.all([p1, p2])).resolves.toEqual(["fresh", "fresh"])
  })

  it("发票/库存同步按依赖精准失效", async () => {
    const kpi = vi.fn(async () => "kpi")
    const proc = vi.fn(async () => "proc")
    const stock = vi.fn(async () => "stock")
    const kpiTrend = vi.fn(async () => "kpi-trend")

    await Promise.all([
      cachedHomeQuery("home-kpi", kpi),
      cachedHomeQuery("home-procurement-trend", proc),
      cachedHomeQuery("home-stock-trend", stock),
      cachedHomeQuery("home-kpi-trend", kpiTrend),
    ])

    // 发票同步：只清 kpi / proc / kpi-trend，不清 stock
    invalidateHomeInvoiceCaches()
    await Promise.all([
      cachedHomeQuery("home-kpi", kpi),
      cachedHomeQuery("home-procurement-trend", proc),
      cachedHomeQuery("home-stock-trend", stock),
      cachedHomeQuery("home-kpi-trend", kpiTrend),
    ])
    expect(kpi).toHaveBeenCalledTimes(2)
    expect(proc).toHaveBeenCalledTimes(2)
    expect(stock).toHaveBeenCalledTimes(1)
    expect(kpiTrend).toHaveBeenCalledTimes(2)

    // 库存同步：只清 kpi / stock / kpi-trend，不清 proc
    invalidateHomeInventoryCaches()
    await Promise.all([
      cachedHomeQuery("home-kpi", kpi),
      cachedHomeQuery("home-procurement-trend", proc),
      cachedHomeQuery("home-stock-trend", stock),
      cachedHomeQuery("home-kpi-trend", kpiTrend),
    ])
    expect(kpi).toHaveBeenCalledTimes(3)
    expect(proc).toHaveBeenCalledTimes(2)
    expect(stock).toHaveBeenCalledTimes(2)
    expect(kpiTrend).toHaveBeenCalledTimes(3)
  })

  it("in-flight 期间触发失效，旧结果不会写脏缓存", async () => {
    let resolveStale!: (value: string) => void
    const stale = vi.fn(
      () => new Promise<string>((resolve) => { resolveStale = resolve })
    )
    const fresh = vi.fn(async () => "new-data")

    const stalePromise = cachedHomeQuery("home-kpi", stale)
    invalidateHomeInvoiceCaches()

    resolveStale("stale-data")
    expect(await stalePromise).toBe("stale-data")

    expect(await cachedHomeQuery("home-kpi", fresh)).toBe("new-data")
    expect(fresh).toHaveBeenCalledTimes(1)
  })
})
