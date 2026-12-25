// @vitest-environment node
import { describe, expect, it } from "vitest"

import { quoteDirectionCounts, type QuoteRow } from "./quote-data"

function row(overrides: Partial<QuoteRow>): QuoteRow {
  return {
    id: "r",
    name: "测试",
    category: "有色现货",
    unit: "元/吨",
    price: 100,
    prev: 100,
    delta: 0,
    pct: 0,
    trend: [100, 100],
    dailyUseT: null,
    hasPrev: true,
    quoteDate: "2026-12-25",
    stale: false,
    order: 0,
    search: "",
    ...overrides,
  }
}

describe("quoteDirectionCounts", () => {
  it("只统计报价行，库存速览不进涨跌家数也不进均值", () => {
    const rows: QuoteRow[] = [
      row({ id: "up", delta: 10, pct: 1 }),
      row({ id: "down", delta: -10, pct: -1 }),
      row({ id: "flat", delta: 0, pct: 0 }),
      row({ id: "inv", category: "库存速览", unit: "吨", delta: 38, pct: 1.52, trend: [] }),
      row({ id: "inv2", category: "库存速览", unit: "吨", delta: 0, pct: 0, trend: [] }),
    ]
    expect(quoteDirectionCounts(rows)).toEqual({
      up: 1,
      down: 1,
      flat: 1,
      avgPct: 0,
    })
  })

  it("没有昨日价的行不算「平」", () => {
    const rows: QuoteRow[] = [
      row({ id: "up", delta: 10, pct: 1 }),
      row({ id: "no-prev", hasPrev: false, delta: 0, pct: 0 }),
    ]
    expect(quoteDirectionCounts(rows)).toEqual({
      up: 1,
      down: 0,
      flat: 0,
      avgPct: 1,
    })
  })
})
