import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { PLANS } from "../data"
import { MONTHS } from "../kpi/data"
import { MARGIN_LINES } from "../summary/data"
import {
  CHART_MONTHS,
  OPEN_MONTH,
  REVENUE,
  REVENUE_PLANS,
  type ChartDataPayload,
} from "./data"
import {
  cagrOf,
  formatMoney,
  formatMonth,
  scaleOf,
  seriesOf,
  tableOf,
} from "./model"
import { RevenueChart } from "./revenue-chart"

describe("Revenue chart data", () => {
  // The chart, the invoice form, the KPI row and the margin summary tell one
  // story.
  it("charts the plans the invoice catalog sells", () => {
    const catalog = PLANS.map((plan) => plan.product).sort()

    expect(REVENUE_PLANS.map((plan) => plan.name).sort()).toEqual(catalog)
  })

  it("has a column per month for every plan", () => {
    for (const plan of REVENUE_PLANS) {
      expect(REVENUE[plan.id]).toHaveLength(CHART_MONTHS.length)
    }
  })

  it("totals every month as the KPI row has it", () => {
    for (const point of seriesOf("all")) {
      const [year, month] = point.month.split("-").map(Number)
      const figures = MONTHS.find(
        (item) =>
          item.month.getFullYear() === year &&
          item.month.getMonth() === month - 1
      )

      expect(point.value).toBe(figures?.netRevenue)
    }
  })

  it("splits the open month as the margin summary's lines do", () => {
    const chartMonths: readonly string[] = CHART_MONTHS
    const open = chartMonths.indexOf(OPEN_MONTH)

    for (const plan of REVENUE_PLANS) {
      const lines = MARGIN_LINES.filter((line) => line.plan === plan.name)

      expect(REVENUE[plan.id][open]).toBe(
        lines.reduce((sum, line) => sum + line.revenue, 0)
      )
    }
  })

  it("forecasts the open month above what is booked, for every plan", () => {
    for (const filter of ["all", ...REVENUE_PLANS.map((plan) => plan.id)]) {
      const series = seriesOf(filter as Parameters<typeof seriesOf>[0])
      const open = series[series.length - 1]

      expect(open.month).toBe(OPEN_MONTH)
      expect(open.forecast).toBeGreaterThan(open.value)
      // Only the open month carries one.
      expect(series.slice(0, -1).every((point) => !point.forecast)).toBe(true)
    }
  })

  it("reads the figures the stat strip shows", () => {
    const series = seriesOf("all")
    const [last, open] = series.slice(-2)

    expect(formatMonth(last.month)).toBe("Oct")
    expect(formatMoney(last.value)).toBe("$114K")
    expect(((last.growth ?? 0) * 100).toFixed(1)).toBe("-8.8")
    expect(formatMoney(open.value)).toBe("$128K")
    expect(formatMoney(open.forecast ?? 0)).toBe("$137K")
    // The open month's change reads off its forecast.
    expect(((open.growth ?? 0) * 100).toFixed(1)).toBe("20.7")
    expect(((cagrOf(series) ?? 0) * 100).toFixed(1)).toBe("-4.7")
    expect(scaleOf(series).ticks.map((tick) => formatMoney(tick))).toEqual([
      "$0",
      "$50K",
      "$100K",
      "$150K",
    ])
  })

  it("exports a row a month, the open one marked to date", () => {
    const rows = tableOf([...CHART_MONTHS], ",").split("\n")

    expect(rows[0]).toBe(
      "Month,Growth Plan,Starter Plan,Onboarding Pack,Advisory Retainer,Scale Plan,Total"
    )
    expect(rows[1]).toBe("Jun 2026,56500,30180,19570,21500,10050,137800")
    expect(rows[6]).toBe("Nov 2026 MTD,53790,27260,19040,18760,9570,128420")
    expect(rows).toHaveLength(7)
  })
})

describe("RevenueChart", () => {
  function renderChart() {
    const user = userEvent.setup()
    render(<RevenueChart />)
    return { user }
  }

  // A slow device paints while the columns and the toolbar are arriving.
  // Each month has its track before its column lands, so none is drawn wide
  // and then narrowed; the toolbar and the plan key, each placed by its own
  // width, wait for their last node.
  it("keeps a track for every month and holds the toolbar and the key until whole", () => {
    renderChart()

    const months = screen.getByRole("radiogroup", { name: "Revenue by month" })
    expect(months.className.split(" ")).toContain("grid")
    expect(months.className.split(" ")).not.toContain("flex")
    // jsdom writes the zero back with its unit.
    expect(months.style.gridTemplateColumns.replace("0px", "0")).toBe(
      `repeat(${CHART_MONTHS.length}, minmax(0, 1fr))`
    )
    expect(within(months).getAllByRole("radio")).toHaveLength(
      CHART_MONTHS.length
    )

    const toolbar = screen.getByRole("group", { name: "Data scope" })
      .parentElement as HTMLElement
    expect(toolbar.className).toContain(
      "[&:not(:has(>[data-toolbar-end]))]:invisible"
    )
    expect(toolbar.lastElementChild).toHaveAttribute("data-toolbar-end")
    expect(toolbar.lastElementChild).toHaveAttribute("hidden")

    // The plan key is centred, so it too is placed by its own width.
    const key = screen.getByRole("group", { name: "Isolate a plan" })
      .parentElement as HTMLElement
    expect(key.className).toContain("[&:not(:has(>[data-key-end]))]:invisible")
    expect(key.lastElementChild).toHaveAttribute("data-key-end")
    expect(key.lastElementChild).toHaveAttribute("hidden")
  })

  it("opens on the last closed month, across every plan", () => {
    renderChart()

    expect(screen.getByText("Revenue by Plan")).toBeInTheDocument()
    expect(
      screen.queryByText("Net revenue by month across 5 plans")
    ).not.toBeInTheDocument()
    for (const label of [
      "Oct Revenue",
      "Top Plan",
      "Nov Forecast",
      "Monthly Growth",
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    expect(screen.getByText("41.8%")).toBeInTheDocument()
    expect(screen.getByText("Compound since Jun")).toBeInTheDocument()
    expect(screen.getByText("vs Sep")).toBeInTheDocument()
    expect(screen.getByText("m/m")).toBeInTheDocument()

    const months = within(
      screen.getByRole("radiogroup", { name: "Revenue by month" })
    ).getAllByRole("radio")
    expect(months).toHaveLength(6)
    expect(
      screen.getByRole("radio", { name: "Oct: $114K, down 8.8% on Sep" })
    ).toBeChecked()
    expect(
      screen.getByRole("radio", {
        name: "Nov to date: $128K, forecast $137K, up 20.7% on Oct",
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("radio", { name: "Jun: $138K, earliest month shown" })
    ).toBeInTheDocument()
  })

  it("keeps the centred four-column stat strip while range and plan use ReUI Selects", async () => {
    const { user } = renderChart()

    const range = screen.getByRole("combobox", { name: /^Month range:/ })
    await user.click(range)
    await user.click(await screen.findByRole("option", { name: /^3 Months/ }))
    expect(
      screen.getByRole("combobox", { name: /^Month range: 3 Months/ })
    ).toBeInTheDocument()

    const plan = screen.getByRole("combobox", { name: /^Plan shown:/ })
    await user.click(plan)
    await user.click(await screen.findByRole("option", { name: /^Scale Plan/ }))
    expect(
      screen.getByRole("combobox", { name: /^Plan shown: Scale Plan/ })
    ).toBeInTheDocument()

    // 采购趋势的统计条保持居中 4 列与 1px 分隔线，只增加 IconTile/Badge。
    const label = screen.getByText("Oct Revenue")
    expect(label.closest("div")?.className).toContain("text-center")
    const strip = label.closest("dl")
    expect(strip?.className).toContain("@[41rem]:grid-cols-4")
    expect(
      strip?.querySelectorAll('[data-slot="icon-tile"]').length
    ).toBeGreaterThanOrEqual(4)
    expect(
      strip?.querySelectorAll('[data-slot="badge"]').length
    ).toBeGreaterThanOrEqual(1)
  })

  it("follows the picked month, the open one to date", async () => {
    const { user } = renderChart()

    await user.click(screen.getByRole("radio", { name: /^Aug: \$132K/ }))
    expect(screen.getByText("Aug Revenue")).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: /^Aug:/ })).toBeChecked()

    await user.click(screen.getByRole("radio", { name: /^Nov to date/ }))
    expect(screen.getByText("Nov to Date")).toBeInTheDocument()
    expect(screen.getByText("est. m/m")).toBeInTheDocument()
  })

  it("isolates one plan from the legend", async () => {
    const { user } = renderChart()

    await user.click(screen.getByRole("button", { name: "Scale Plan" }))

    expect(
      screen.queryByText("Net revenue from Scale Plan by month")
    ).not.toBeInTheDocument()
    expect(screen.getByText("Plan Share")).toBeInTheDocument()
    expect(
      screen.getByRole("radio", { name: /^Oct: \$9K/ })
    ).toBeInTheDocument()
  })

  // 2026-12-01：首页 chart-9 接入真实采购趋势。只传 data 换数据源，
  // 版式、色调、图型、字号仍走原 chart-9 的组件。
  const REAL_DATA: ChartDataPayload = {
    year: 2026,
    months: ["2026-09", "2026-10", "2026-11"],
    plans: [
      { id: "m0", name: "碳钢盘条", color: "var(--color-teal-500)" },
      { id: "m1", name: "铁合金", color: "var(--color-amber-400)" },
      { id: "m2", name: "不锈钢丝", color: "var(--color-violet-500)" },
      { id: "m3", name: "钢带", color: "var(--color-sky-500)" },
      { id: "m4", name: "其他", color: "var(--color-rose-400)" },
    ],
    revenue: {
      m0: [1200, 1300, 1400],
      m1: [800, 900, 1000],
      m2: [300, 320, 340],
      m3: [200, 210, 220],
      m4: [100, 110, 120],
    },
    prev: { "2026-09": 2000, "2026-10": 2300, "2026-11": 2500 },
    openMonth: null,
    defaultMonth: "2026-11",
    bookedThrough: "2026-11",
    syncedAt: "刚刚",
    fetchedAt: "2026-12-01T00:00:00.000Z",
  }

  it("有 data 时首帧即显示真实品类名、金额与中文文案", () => {
    render(<RevenueChart data={REAL_DATA} />)

    expect(screen.getByText("采购趋势")).toBeInTheDocument()
    expect(
      screen.queryByText("按品类划分的月度采购额，含去年同期")
    ).not.toBeInTheDocument()
    for (const name of [
      "碳钢盘条",
      "铁合金",
      "不锈钢丝",
      "钢带",
      "其他",
    ]) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0)
    }
    // 最新月 1400+1000+340+220+120 = 3080 万元；真数据按万元展示。
    expect(screen.getAllByText("3,080万").length).toBeGreaterThan(0)
    expect(screen.getByText("较去年同月")).toBeInTheDocument()
    expect(screen.getByText(/万元/)).toBeInTheDocument()
    expect(screen.queryByText("Revenue by Plan")).not.toBeInTheDocument()
    expect(screen.queryByText("Growth Plan")).not.toBeInTheDocument()
  })

  it("年模式：横轴是年份、4 张统计卡、文案用年口径", () => {
    const yearData: ChartDataPayload = {
      ...REAL_DATA,
      granularity: "year",
      months: ["2023", "2024", "2025", "2026"],
      prev: { "2023": 2000, "2024": 2300, "2025": 2500, "2026": 2600 },
      defaultMonth: "2026",
      bookedThrough: "2026-11",
    }
    render(<RevenueChart data={yearData} />)

    expect(screen.getByText("采购趋势")).toBeInTheDocument()
    expect(
      screen.queryByText("按品类划分的年度采购额，含上年对比")
    ).not.toBeInTheDocument()
    // 副标题已全站删除，年度口径由统计条承担。
    // 统计条补回 4 张：采购额 / 主力品类 / 年均采购额 / 年均增长。
    expect(screen.getByText("年均采购额")).toBeInTheDocument()
    expect(screen.getByText("年均增长")).toBeInTheDocument()
    expect(screen.getByText("主力品类")).toBeInTheDocument()
    expect(screen.getByText("较上年")).toBeInTheDocument()
    // 横轴刻度是裸年份数字（不带「年」字，避免 12 根柱挤）。
    expect(screen.getAllByText("2026").length).toBeGreaterThan(0)
    expect(screen.queryByText("月度环比")).not.toBeInTheDocument()
    expect(screen.queryByText("较去年同月")).not.toBeInTheDocument()
  })

  it("空库数据（months/plans 为空、point 为 undefined）时正常降级不报错", () => {
    const emptyData: ChartDataPayload = {
      year: 0,
      granularity: "year",
      months: [],
      plans: [],
      revenue: {},
      prev: {},
      openMonth: null,
      defaultMonth: "",
      bookedThrough: "",
      syncedAt: "刚刚",
      fetchedAt: "2026-12-23T00:00:00.000Z",
    }
    render(<RevenueChart data={emptyData} />)

    expect(screen.getByText("采购趋势")).toBeInTheDocument()
    expect(screen.getByText("年度采购额")).toBeInTheDocument()
    expect(screen.getByText("主力品类")).toBeInTheDocument()
    expect(screen.getByText("年均采购额")).toBeInTheDocument()
    expect(screen.getByText("年均增长")).toBeInTheDocument()
    expect(screen.getAllByText("暂无数据").length).toBeGreaterThanOrEqual(3)
    expect(screen.getByText("n/a")).toBeInTheDocument()
  })

  it("无 data 时 demo 路径与 ReUI 原版完全一致", () => {
    render(<RevenueChart />)

    expect(screen.getByText("Revenue by Plan")).toBeInTheDocument()
    expect(
      screen.queryByText("Net revenue by month across 5 plans")
    ).not.toBeInTheDocument()
    for (const name of REVENUE_PLANS.map((plan) => plan.name)) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0)
    }
    expect(screen.getAllByText("$114K").length).toBeGreaterThan(0)
    expect(
      screen.queryByText(/Demo figures, unaudited/)
    ).not.toBeInTheDocument()
    expect(screen.queryByText("采购趋势")).not.toBeInTheDocument()
  })
})
