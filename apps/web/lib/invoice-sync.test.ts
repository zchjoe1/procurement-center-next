import { describe, expect, it } from "vitest"

import { backfillMonths, defaultMonths } from "./invoice-sync"

/**
 * 发票同步的纯函数口径。金额换算与 scaleArr 在模块内部，这里是外部可观察的
 * 窗口断言；字段映射由端到端同步验证（见真实桥拉取结果）。
 */
describe("发票同步窗口", () => {
  it("默认当月 + 前 2 个月，按时间正序", () => {
    const now = new Date(2026, 10, 30) // 2026-11-30（month 是 0-based）
    expect(defaultMonths(now)).toEqual(["2026-09", "2026-10", "2026-11"])
  })

  it("跨年不丢月份", () => {
    const now = new Date(2026, 0, 15) // 2026-01
    expect(defaultMonths(now)).toEqual(["2025-11", "2025-12", "2026-01"])
  })

  it("回填从指定月到当月（含首尾）", () => {
    const now = new Date(2026, 10, 30)
    const months = backfillMonths("2026-09", now)
    expect(months).toEqual(["2026-09", "2026-10", "2026-11"])
  })

  it("回填起点晚于当月时返回空", () => {
    const now = new Date(2026, 10, 30)
    expect(backfillMonths("2026-12", now)).toEqual([])
  })
})
