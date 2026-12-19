import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { MonthLeads } from "./data"

import { Chart } from "./chart"

/** 与 toMonthLeads 返回一致：当期/去年同月金额都是万元。 */
const realData: MonthLeads[] = [
  { month: "1月", name: "2026年1月", current: 1200, prior: 1000 },
  { month: "2月", name: "2026年2月", current: 1500, prior: 1300 },
  { month: "3月", name: "2026年3月", current: 1800, prior: 1400 },
]

describe("chart-52 月度采购额", () => {
  it("传入真数据时首帧显示真实月份、年份与合计，不回落 demo", () => {
    const html = renderToString(
      <Chart data={realData} years={{ current: 2026, prior: 2025 }} />
    )

    expect(html).toContain("月度采购额")
    expect(html).toContain("发票日期口径 · 价税合计（万元）")
    expect(html).toContain("2026年1月")
    expect(html).toContain("2026年2月")
    expect(html).toContain("2026年3月")
    // 图例用真实年份与合计（4500 / 3700 万元），不是 demo 的 6158 / 5126。
    expect(html).toContain("2026")
    expect(html).toContain("2025")
    expect(html).toContain("4,500")
    expect(html).toContain("3,700")
    expect(html).toContain("数据截至 2026年3月")
    expect(html).toContain("月")
    expect(html).toContain("季度")
    expect(html).toContain("线性趋势")

    expect(html).not.toContain("6,158")
    expect(html).not.toContain("5,126")
    expect(html).not.toContain("2025年1月")
    expect(html).not.toContain("Inbound Leads")
  })

  it("不传 data 时保留原 demo 数据，其它调用方不受影响", () => {
    const html = renderToString(<Chart />)
    expect(html).toContain("月度采购额")
    expect(html).toContain("6,158")
    expect(html).toContain("5,126")
    expect(html).toContain("2025年1月")
    expect(html).not.toContain("4,500")
  })
})
