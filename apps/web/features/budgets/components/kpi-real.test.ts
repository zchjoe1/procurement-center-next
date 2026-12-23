import { describe, expect, it } from "vitest"

import type { InventorySummary } from "./inventory-data"
import { summaryToTiles } from "./kpi-real"

const summary = (over: Partial<InventorySummary> = {}): InventorySummary => ({
  total: 100,
  stockQty: 9263,
  safetyQty: 0,
  outCount: 0,
  lowCount: 0,
  gapTotal: 0,
  pendingQty: 0,
  outQty: 0,
  outPrevMonth: 0,
  stockDelta: 0,
  stockBaseDate: null,
  stockTrend: [],
  stockTrendBase: null,
  ...over,
})

describe("现存量 KPI 副行：较昨日", () => {
  it("有涨跌幅时 lead 带符号，rest 为较昨日", () => {
    expect(summaryToTiles(summary({ stockDelta: 3.2 })).stock.delta).toEqual({
      lead: "+3.2 吨",
      rest: "较昨日",
    })
    expect(summaryToTiles(summary({ stockDelta: -63 })).stock.delta).toEqual({
      lead: "-63 吨",
      rest: "较昨日",
    })
  })

  it("无快照（delta=0/baseDate=null）时留「—」，不拿持平冒充真数", () => {
    const stock = summaryToTiles(
      summary({ stockDelta: 0, stockBaseDate: null })
    ).stock
    expect(stock.delta).toEqual({ lead: "—", rest: "较昨日" })
    expect(stock.chartTitle).toBe("现存量（真实库存快照）")
  })

  it("有基准日且 delta=0 时显示持平", () => {
    const stock = summaryToTiles(
      summary({ stockDelta: 0, stockBaseDate: "2026-12-22" })
    ).stock
    expect(stock.delta).toEqual({ lead: "持平", rest: "较昨日" })
  })
})

describe("现存量 KPI 迷你柱图：真快照趋势", () => {
  const trend = [10420.309, 11012.682]

  it("有真序列时 stock.bars 前 N 根是真值、凑满 10 根，title 标出最早快照日", () => {
    const tiles = summaryToTiles(
      summary({ stockTrend: trend, stockTrendBase: "2026-11-30" })
    )
    expect(tiles.stock.bars.slice(0, trend.length)).toEqual(trend)
    expect(tiles.stock.bars).toHaveLength(10)
    expect(tiles.stock.bars.slice(trend.length)).toEqual(Array(8).fill(0))
    expect(tiles.stock.chartTitle).toBe("现存趋势（2026-11-30 起每日快照）")
  })

  it("其余三卡 bars 是 10 根空柱；无快照时 stock.bars 也是 10 根空柱", () => {
    const tiles = summaryToTiles(
      summary({
        stockTrend: trend,
        stockTrendBase: "2026-11-30",
        outCount: 2,
        lowCount: 3,
        outQty: 120,
        outPrevMonth: 0,
      })
    )
    for (const bars of [
      tiles.replenish.bars,
      tiles.incoming.bars,
      tiles.shipped.bars,
    ]) {
      expect(bars).toHaveLength(10)
      expect(bars.every((value) => value === 0)).toBe(true)
    }
    expect(summaryToTiles(summary()).stock.bars).toEqual(Array(10).fill(0))
  })
})
