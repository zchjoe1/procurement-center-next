import { describe, expect, it } from "vitest"

import {
  MAX_SANE_PCT,
  dateFromDayNum,
  parseSteelHome,
  resolveFuturesQuote,
  todayCN,
} from "./market-fetch"

describe("期货涨跌幅的合理性校验", () => {
  it("正常行用「收盘 − 涨跌额」推昨结算", () => {
    const quote = resolveFuturesQuote({ close: 3053, pct: 0.33, chg: 10 }, 3043)
    expect(quote).toEqual({ prevSettle: 3043, pct: 0.33, suspect: false })
  })

  it("上游给坏值（涨跌幅超上限）时退回前一日收盘重算", () => {
    // 2026-11-22 实况：价格 649.5 却给 -92.31%
    const quote = resolveFuturesQuote({ close: 649.5, pct: -92.31, chg: -7795.5 }, 652.5)
    expect(quote?.suspect).toBe(true)
    expect(quote?.prevSettle).toBe(652.5)
    expect(Math.abs(quote?.pct ?? 0)).toBeLessThan(MAX_SANE_PCT)
  })

  it("没有前一日可依时宁可返回 null，不入假数", () => {
    expect(resolveFuturesQuote({ close: 649.5, pct: -92.31, chg: -7795.5 }, Number.NaN)).toBeNull()
  })
})

describe("钢之家只写「N日」的日期反推", () => {
  it("当天或已过去的日期落在本月", () => {
    const today = todayCN()
    const day = Number(today.slice(8, 10))
    expect(dateFromDayNum(day)).toBe(today)
  })

  it("写着比今天还大的日子，说明是上个月的报价", () => {
    const today = todayCN()
    const day = Number(today.slice(8, 10))
    const nextDay = Math.min(28, day + 1)
    if (nextDay <= day) return // 月末当天无法构造，跳过
    const date = dateFromDayNum(nextDay)
    expect(date < today).toBe(true)
  })
})

describe("钢之家钢坯解析", () => {
  it("从「Q235 方坯 N日 各市场价 … 均价」行取最后一个数", () => {
    const html =
      "<table><tr><td>Q235 方坯 3日 2950 2960 2970 2964</td></tr></table>"
    const rows = parseSteelHome(html)
    const billet = rows.find((row) => row.name === "钢坯")
    expect(billet?.price).toBe(2964)
    expect(billet?.category).toBe("钢铁原料")
    expect(billet?.unit).toBe("元/吨")
  })

  it("结构改到认不出时返回空数组，不抛错", () => {
    expect(parseSteelHome("<table><tr><td>换个版式</td></tr></table>")).toEqual([])
  })
})
