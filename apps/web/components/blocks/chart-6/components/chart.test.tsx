import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { PurchaseChartData } from "./data"

import { Chart } from "./chart"

/** 与 toChart6Data 返回一致：条数是明细行数，金额单位是万元。 */
const realData: PurchaseChartData = {
  periods: [
    { value: "12m", label: "近 12 月", months: 12 },
    { value: "6m", label: "近 6 月", months: 6 },
    { value: "3m", label: "近 3 月", months: 3 },
  ],
  rows: [
    {
      day: Date.UTC(2026, 0, 1),
      label: "2026年1月",
      orders: 1200,
      ordersPrevious: 1000,
      revenue: 12000,
      revenuePrevious: 10000,
    },
    {
      day: Date.UTC(2026, 1, 1),
      label: "2026年2月",
      orders: 1500,
      ordersPrevious: 1300,
      revenue: 15000,
      revenuePrevious: 13000,
    },
  ],
  orderCount: 12345,
  orderCountPrevious: 11000,
  totalAmount: 98765,
  totalAmountPrevious: 87000,
}

describe("chart-6 采购概览指标", () => {
  it("真数据首帧：发票条数/采购额显真值，活跃用户与 p95 延迟显「—」", () => {
    const html = renderToString(<Chart data={realData} />)

    // 两张有真值的卡直接用 kpi 口径，不回落 demo 数字。
    expect(html).toContain("采购概览指标")
    expect(html).toContain("发票条数")
    expect(html).toContain("12,345")
    expect(html).toContain("98,765 万元")

    // 没有口径的两格只留空位，绝不编数。
    expect(html).toContain("活跃用户")
    expect(html).toContain("p95 延迟")
    expect((html.match(/—/g) ?? []).length).toBeGreaterThanOrEqual(2)

    // 图走真实月份与去年同月；期间切换用 adapter 的「近 N 月」。
    expect(html).toContain("2026年1月")
    expect(html).toContain("2026年2月")
    expect(html).toContain("去年同月")
    expect(html).toContain("近 12 月")
    expect(html).not.toContain("7天")
    expect(html).not.toContain("30天")

    // demo 文案与示例事件不能混进真数据卡。
    expect(html).not.toContain("Platform Metrics")
    expect(html).not.toContain("Active Users")
    expect(html).not.toContain("p95 Latency")
    expect(html).not.toContain("v4.2 发布")
    expect(html).not.toContain("6,158")
  })

  it("不传 data 时保留原 demo 数据，其它调用方不受影响", () => {
    const html = renderToString(<Chart />)

    expect(html).toContain("采购概览指标")
    expect(html).not.toContain("12,345")
    expect(html).not.toContain("98,765 万元")
    expect(html).toContain("近 30 天")
  })
})
