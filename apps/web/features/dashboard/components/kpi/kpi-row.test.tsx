import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { HomeKpiTrendPayload } from "@/lib/home-kpi-trend"

import { REFERENCE_MONTH } from "./data"
import type { HomeKpiPayload } from "./home-kpi-types"
import { KpiRow } from "./kpi-row"

const KPI: HomeKpiPayload = {
  stockQty: 8733,
  stockDelta: -12,
  stockBaseDate: "2026-11-25",
  sku: 496,
  zeroStock: 2,
  replenish: 88,
  gapTotal: 1191.7,
  outCount: 22,
  lowCount: 66,
  nearSafety: 33,
  lowConcern: 25,
  watchQty: 193,
  monthPurchase: 6353,
  mom: 1.2,
  momPartial: false,
  yearTotal: 62367.3,
  monthAvg: 5669.8,
  fetchedAt: "2026-12-01T03:12:30.000Z",
}

const TREND: HomeKpiTrendPayload = {
  stockDaily: [
    { date: "2026-11-24", tons: 8810 },
    { date: "2026-11-25", tons: 8733 },
  ],
  purchaseMonthly: [
    { ym: "2026-10", wan: 5500 },
    { ym: "2026-11", wan: 6353 },
  ],
  gapDaily: [
    { date: "2026-11-30", tons: 1800.5 },
    { date: "2026-12-01", tons: 1866.4 },
  ],
  warnDaily: [
    { date: "2026-11-30", count: 34 },
    { date: "2026-12-01", count: 35 },
  ],
  fetchedAt: "2026-12-01T03:12:30.000Z",
}

// recharts' ResponsiveContainer measures itself; jsdom lays nothing out.
const measure = HTMLElement.prototype.getBoundingClientRect

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return this.classList.contains("recharts-responsive-container")
        ? new DOMRect(0, 0, 640, 256)
        : measure.call(this)
    }
  )
})

afterEach(() => {
  vi.restoreAllMocks()
})

function renderRow(trendData?: HomeKpiTrendPayload | null) {
  return render(
    <KpiRow
      month={REFERENCE_MONTH}
      state="ready"
      initialData={KPI}
      trendData={trendData}
    />
  )
}

describe("KpiRow 迷你趋势真数据", () => {
  it("未传 trendData 时四卡仍走原 demo 月序列", () => {
    renderRow()

    // 14 月 demo 窗口（当前月 2026-11）首 5月26、末 6月27。
    expect(screen.getAllByText("5月26").length).toBeGreaterThan(0)
    expect(screen.getAllByText("6月27").length).toBeGreaterThan(0)
    expect(screen.queryByText("11-25")).toBeNull()
  })

  it("传 null 时与未传一致：demo 路径不被打断", () => {
    renderRow(null)

    expect(screen.getAllByText("6月27").length).toBeGreaterThan(0)
    expect(screen.queryByText("11-25")).toBeNull()
  })

  it("真数据路径：现存量卡用真实日期横轴，采购额卡用真实月份", () => {
    renderRow(TREND)

    // 日快照首/末标签（11-25 为末点），月份标签用真发票年月。
    expect(screen.getByText("11-24")).toBeInTheDocument()
    expect(screen.getByText("11-25")).toBeInTheDocument()
    expect(screen.getAllByText("11月26").length).toBeGreaterThan(0)
    // 四卡都不再有 demo 的假月份；无历史的两卡只有空柱，不标假日期。
    expect(screen.queryByText("5月26")).toBeNull()
    expect(screen.queryByText("6月27")).toBeNull()
  })

  it("两卡有 ≥2 个物料级真快照时画真曲线，不再画当前值水平线", () => {
    renderRow(TREND)

    // gapDaily / warnDaily 的两个真快照日必须作为横轴标签出现。
    expect(screen.getAllByText("11-30").length).toBeGreaterThan(0)
    expect(screen.getAllByText("12-01").length).toBeGreaterThan(0)
  })

  it("两卡只有 1 个快照点时回退到当前值水平线，不画假曲线", () => {
    renderRow({
      ...TREND,
      gapDaily: [{ date: "2026-12-01", tons: 1866.4 }],
      warnDaily: [{ date: "2026-12-01", count: 35 }],
    })

    // 单点路径 day 留空，横轴不该出现该日期。
    expect(screen.queryByText("12-01")).toBeNull()
  })

  it("真数据路径：主读数仍是真值，不因趋势换源而回退", () => {
    renderRow(TREND)

    expect(screen.getByText("8,733 吨")).toBeInTheDocument()
    expect(screen.getByText("88 项")).toBeInTheDocument()
    expect(screen.getByText("33 项")).toBeInTheDocument()
    expect(screen.getByText("¥6,353.0 万")).toBeInTheDocument()
  })

  it("真数据序列为空时只留空柱，不退回 demo 假数据", () => {
    renderRow({
      stockDaily: [],
      purchaseMonthly: [],
      gapDaily: [],
      warnDaily: [],
      fetchedAt: TREND.fetchedAt,
    })

    expect(screen.queryByText("5月26")).toBeNull()
    expect(screen.queryByText("6月27")).toBeNull()
    expect(screen.getByText("8,733 吨")).toBeInTheDocument()
  })
})
