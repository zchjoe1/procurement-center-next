import { fireEvent, render, screen } from "@testing-library/react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { HomeStockTrendPayload } from "@/lib/home-stock-trend"

import { Chart, realPeriodsOf, realWindowOf } from "./chart"

/** 与 InventoryDayTotal 里 2026-07 → 2026-12 的每月最后快照一致（吨）。 */
/** 全量真快照日：最近 30 天（含 12-01）19 个，其中最近 7 天 4 个；
 *  ⛔ 11-03 / 11-24 等缺的日期不存在，不能补成 30 根柱。 */
const daily: HomeStockTrendPayload["daily"] = [
  { date: "2026-09-30", raw: 9420.5, product: 10050.2 },
  { date: "2026-10-15", raw: 9380.1, product: 10010.7 },
  { date: "2026-10-31", raw: 8510.194, product: 9964.909 },
  { date: "2026-11-02", raw: 9480, product: 10120 },
  { date: "2026-11-04", raw: 9460, product: 10140 },
  { date: "2026-11-06", raw: 9440, product: 10160 },
  { date: "2026-11-08", raw: 9420, product: 10180 },
  { date: "2026-11-10", raw: 9400, product: 10200 },
  { date: "2026-11-12", raw: 9380, product: 10220 },
  { date: "2026-11-14", raw: 9360, product: 10240 },
  { date: "2026-11-16", raw: 9340, product: 10260 },
  { date: "2026-11-17", raw: 9320, product: 10280 },
  { date: "2026-11-18", raw: 9300, product: 10300 },
  { date: "2026-11-19", raw: 9280, product: 10320 },
  { date: "2026-11-20", raw: 9260, product: 10340 },
  { date: "2026-11-21", raw: 9240, product: 10360 },
  { date: "2026-11-22", raw: 9220, product: 10380 },
  { date: "2026-11-23", raw: 9200, product: 10400 },
  { date: "2026-11-25", raw: 9180, product: 10420 },
  { date: "2026-11-27", raw: 9160, product: 10440 },
  { date: "2026-11-29", raw: 9140, product: 10460 },
  { date: "2026-12-01", raw: 8733.276, product: 11012.682 },
]

const stockTrend: HomeStockTrendPayload = {
  points: [
    { ym: "2026-07", raw: 9966.098, product: 8651.57, snapDate: "2026-07-31" },
    { ym: "2026-08", raw: 11457.522, product: 9212.569, snapDate: "2026-08-31" },
    { ym: "2026-09", raw: 11402.298, product: 8877.22, snapDate: "2026-09-30" },
    { ym: "2026-10", raw: 8510.194, product: 9964.909, snapDate: "2026-10-31" },
    { ym: "2026-11", raw: 8796.276, product: 10420.309, snapDate: "2026-11-30" },
    { ym: "2026-12", raw: 8733.276, product: 11012.682, snapDate: "2026-12-01" },
  ],
  daily,
  coverageHistory: [
    { date: "2026-11-16", coverage: 0.875, rated: 24, pass: 21, scope: "category" },
    { date: "2026-11-20", coverage: 0.913, rated: 23, pass: 21, scope: "category" },
    { date: "2026-11-25", coverage: 0.957, rated: 23, pass: 22, scope: "category" },
  ],
  coverageNow: 0.7822,
  coverageScope: 652,
  bookedThrough: "2026-12-01",
  fetchedAt: "2026-12-01T00:00:00.000Z",
}

describe("chart-36 库存趋势数据接入", () => {
  it("传入真数据时首帧显示真吨位、真覆盖率与真快照日期，不回落 demo", () => {
    const html = renderToString(<Chart data={stockTrend} />)

    // KPI 取最新快照（2026-12）：8,733 / 11,013 吨，覆盖率是当前物料级真值；合计库存卡已删。
    expect(html).toContain("8,733 吨")
    expect(html).toContain("11,013 吨")
    expect(html).not.toContain("合计库存")
    expect(html).toContain("78.2%")
    expect(html).toContain("652 种物料")
    // 第二张卡不再把「当前物料值」贴成某月覆盖率，而是折线同口径的真末值。
    expect(html).toContain("品类达标率")
    expect(html).toContain("95.7%")
    expect(html).not.toContain("12月覆盖率")
    // 副标题已全站删除，年份/快照日说明不再出现在 DOM 中。
    expect(html).not.toContain("2026年")
    // Intl 的 zh-CN 输出随 Node ICU 版本变化（浏览器 12月1日 / 精简 ICU 12/1）。
    expect(html).not.toMatch(/截至 (12月1日|12\/1)/)
    expect(html).not.toContain("近7天，4 个真实快照日")
    // 副标题已删，但图表 aria-label 仍保留窗口说明供读屏使用。
    expect(html).toContain("近7天对比原材料与产品库存（4 个真实快照日）")
    // 粒度按钮换成真数据的 7天/30天，demo 的按月/按季不出现。
    expect(html).toContain("30天")
    expect(html).toContain("7天")
    expect(html).not.toContain("按月")
    expect(html).not.toContain("按季")
    // 流水条改显真快照日期，没有逐笔入账的假账目。
    expect(html).toContain("12/01 closed")
    expect(html).toContain("11/25 closed")
    expect(html).not.toContain("11月 closed")
    expect(html).not.toContain("11月覆盖率")
    expect(html).not.toMatch(/截至 (11月27日|11\/27)/)
    expect(html).not.toContain("盘条 H08A")
    expect(html).not.toContain("NaN")
    expect(html).not.toContain("Infinity")
    expect(html).not.toContain("undefined")
  })

  it("不传 data 时原样保留 demo 逐笔入账首帧", () => {
    const html = renderToString(<Chart />)

    expect(html).toContain("11月覆盖率")
    expect(html).toContain("81.0%")
    expect(html).not.toMatch(/截至 (11月27日|11\/27)/)
    expect(html).toContain("11月进行中")
    // demo 路径逐字不变：工具栏仍是按月/按季，不露真数据的 7天/30天。
    expect(html).toContain("按月")
    expect(html).toContain("按季")
    expect(html).not.toContain("30天")
    expect(html).not.toContain("7天")
    expect(html).not.toContain("78.2%")
  })

  it("data 为 null 时同样回落到 demo", () => {
    const html = renderToString(<Chart data={null} />)
    expect(html).toContain("11月覆盖率")
    expect(html).not.toContain("78.2%")
  })

  it("真数据隐藏无作用的实时开关，demo 保留原按钮", () => {
    const real = renderToString(<Chart data={stockTrend} />)
    // 真数据是时点快照，没有逐笔动画可播：开关与「已暂停」状态都不该出现。
    expect(real).not.toContain("已暂停，点击恢复")
    expect(real).not.toContain("已暂停")
    expect(real).toContain("时点快照")

    const demo = renderToString(<Chart />)
    expect(demo).toContain("已暂停，点击恢复")
    expect(demo).toContain("已暂停")
    expect(demo).not.toContain("时点快照")
  })

  it("无物料级覆盖率真值时也不出现 NaN / Infinity / undefined", () => {
    const html = renderToString(
      <Chart data={{ ...stockTrend, coverageNow: null, coverageScope: 0 }} />
    )
    expect(html).toContain("无物料级数据")
    expect(html).toContain("0.0%")
    expect(html).not.toContain("NaN")
    expect(html).not.toContain("Infinity")
    expect(html).not.toContain("undefined")
  })

  it("30 天窗口只画真实快照日：19 根柱、横轴真日期、缺的日期不补", () => {
    const window = realWindowOf(stockTrend, "30d")
    const periods = realPeriodsOf(stockTrend, "30d")
    expect(window).toHaveLength(19)
    expect(periods).toHaveLength(19)

    const expectedDates = daily
      .filter((point) => point.date >= "2026-11-02")
      .map((point) => point.date)
    expect(expectedDates).toHaveLength(19)
    expect(periods.map((period) => period.title)).toEqual(expectedDates)
    expect(periods.map((period) => period.key)).toEqual(
      expectedDates.map((date) => date.slice(5).replace("-", "/"))
    )
    expect(periods.at(-1)).toMatchObject({
      key: "12/01",
      status: "open",
      revenue: 8733.276,
      expenses: 11012.682,
      posted: { revenue: 8733.276, expenses: 11012.682 },
      // 12/01 无品类覆盖率历史，沿用最后已知真值 0.957（不插值、不编数）。
      margin: 0.957,
    })
    expect(
      periods.slice(0, -1).every((period) => period.status === "closed")
    ).toBe(true)

    // 覆盖率是真历史曲线：11/16 前无数据取首值，11/16/20/25 逐日变化，
    // 之后无新测量的日子沿用 11/25 的 0.957，而不是整条水平线。
    const byDate = new Map(periods.map((p) => [p.title, p.margin]))
    expect(byDate.get("2026-11-16")).toBe(0.875)
    expect(byDate.get("2026-11-20")).toBe(0.913)
    expect(byDate.get("2026-11-25")).toBe(0.957)
    expect(byDate.get("2026-12-01")).toBe(0.957)
    expect(new Set(periods.map((p) => p.margin)).size).toBeGreaterThan(1)

    // 没快照的日期不能因为「30 天」被补成柱子。
    for (const absent of ["11/03", "11/24", "11/30", "12/02"]) {
      expect(periods.map((period) => period.key)).not.toContain(absent)
    }
  })

  it("7 天窗口只剩 4 根真快照柱，窗口外老快照不混进来", () => {
    expect(realWindowOf(stockTrend, "7d")).toHaveLength(4)
    expect(
      realPeriodsOf(stockTrend, "7d").map((period) => period.title)
    ).toEqual(["2026-11-25", "2026-11-27", "2026-11-29", "2026-12-01"])
    expect(realPeriodsOf(stockTrend, "7d").map((period) => period.key)).toEqual(
      ["11/25", "11/27", "11/29", "12/01"]
    )
  })

  it("默认 7 天，工具栏切到 30 天后柱与文案跟着展开，KPI 仍取全量最新快照", () => {
    const { container } = render(<Chart data={stockTrend} />)
    expect(container.textContent).not.toContain("近7天，4 个真实快照日")
    expect(container.textContent).not.toContain("合计库存")

    fireEvent.click(screen.getByRole("button", { name: "30天" }))

    expect(container.textContent).not.toContain("近30天，19 个真实快照日")
    expect(
      container
        .querySelector('[aria-label*="对比原材料与产品库存"]')
        ?.getAttribute("aria-label")
    ).toContain("近30天对比原材料与产品库存（19 个真实快照日）")
    expect(container.textContent).not.toContain("合计库存")
    expect(container.textContent).not.toContain("近7天，4 个真实快照日")
  })
})
