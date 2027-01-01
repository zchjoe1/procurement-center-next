import { readdirSync, readFileSync } from "node:fs"

import { render, screen } from "@testing-library/react"
import { Toaster } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// SalesControl 的「查看明细」用 useRouter 跳质量分析，测试里桩掉导航。
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

import { ORDERS } from "./data"
import { monthFigures, REFERENCE_MONTH, runwayOf } from "./kpi/data"
import { RevenueDashboard } from "./revenue-dashboard"

const KPI_TITLES = ["原材料现存量 (吨)", "需补货", "接近安全", "最新月采购额"]

// recharts' ResponsiveContainer measures itself with getBoundingClientRect on
// mount, and jsdom lays nothing out, so every chart measures 0x0 and recharts
// warns through console.warn on each render. Only the chart containers get a
// size, the h-64 the block gives them; every other element measures as jsdom
// has it.
const measure = HTMLElement.prototype.getBoundingClientRect

const HOME_KPI_STUB = {
  stockQty: 9263,
  stockDelta: 0,
  stockBaseDate: "2026-11-27",
  sku: 496,
  zeroStock: 2,
  replenish: 88,
  gapTotal: 1191.7,
  outCount: 22,
  lowCount: 66,
  nearSafety: 33,
  lowConcern: 25,
  watchQty: 193,
  monthPurchase: 5698.1,
  mom: 1.2,
  momPartial: true,
  yearTotal: 62367.3,
  monthAvg: 5669.8,
  fetchedAt: "2026-11-28T03:12:30.000Z",
}

const CERT_STUB = {
  rows: [
    {
      id: 13,
      supplier: "宝山钢铁股份有限公司",
      type: "ISO9001",
      name: "质量管理体系认证证书",
      expiryDate: "2026-11-28",
      daysLeft: 1,
      designated: "定点",
    },
  ],
  count: 1,
  expiredCount: 0,
  urgentCount: 1,
  fetchedAt: "2026-11-27T01:00:00.000Z",
}

const TREND_STUB = {
  year: 2026,
  years: [2026],
  months: [],
  kpi: {
    curTotal: 100,
    prevTotal: 90,
    yoyPct: 11.1,
    peakMonth: "11 月",
    peakValue: 100,
    monthCount: 1,
    avg: 100,
  },
  fetchedAt: "2026-11-27T01:00:00.000Z",
}

function stubFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes("home-kpi")) {
        return new Response(JSON.stringify(HOME_KPI_STUB), { status: 200 })
      }
      if (url.includes("cert-alerts")) {
        return new Response(JSON.stringify(CERT_STUB), { status: 200 })
      }
      if (url.includes("procurement-trend")) {
        return new Response(JSON.stringify(TREND_STUB), { status: 200 })
      }
      return new Response(JSON.stringify({ error: "not stubbed" }), {
        status: 500,
      })
    })
  )
}

beforeEach(() => {
  stubFetch()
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
  vi.unstubAllGlobals()
})

function renderDashboard() {
  render(
    <>
      <RevenueDashboard />
      <Toaster />
    </>
  )
}

describe("Dashboard data", () => {
  // The KPI row reads this month off kpi/data.ts; these are the figures the
  // dashboard's metric panels showed before it.
  it("reads November 2026 as the KPI row's month", () => {
    const month = monthFigures(REFERENCE_MONTH)

    expect(month.netRevenue).toBe(128420)
    expect(month.grossMargin).toBe(71.9)
    expect(runwayOf(month)).toBe(18.4)
    expect(month.onTime).toBe(86.4)
  })

  // The margin summary reads the same month's invoices as the KPI row.
  it("adds the month's invoices up to the KPI row's net revenue", () => {
    const issued = ORDERS.filter((order) => order.date >= "2026-11-01")

    expect(issued).toHaveLength(16)
    expect(issued.reduce((sum, order) => sum + order.amount, 0)).toBe(
      monthFigures(REFERENCE_MONTH).netRevenue
    )
  })

  it("gives every invoice a unique id", () => {
    const ids = ORDERS.map((order) => order.id)

    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe("RevenueDashboard", () => {
  it("本月亮点读 SSR 真质量数据；取数失败显错误态而非假数据", async () => {
    const quality = {
      period: "2026-12",
      prevPeriod: "2026-11",
      rate: 75,
      prevRate: 94.8,
      diff: -19.8,
      pass: 3,
      fail: 1,
      batches: 4,
      categories: [{ name: "碳钢盘条", batches: 3, rate: 100 }],
      categoryTotalBatches: 4,
      lowest: { name: "化工粉料", batches: 1, rate: 0 },
      failBatches: [
        { no: "YA67016", material: "天然金红石(药)", failItems: "V2O5" },
      ],
      fetchedAt: "2026-12-01T09:34:28.978Z",
    }
    const real = render(
      <>
        <RevenueDashboard qualitySummaryInitial={quality} />
        <Toaster />
      </>
    )
    expect(screen.queryByText(/2026年12月 · 采购中心/)).toBeNull()
    expect(screen.getByText("75.0%")).toBeTruthy()
    expect(screen.queryByText(/94.5%/)).toBeNull()
    real.unmount()

    render(
      <>
        <RevenueDashboard qualitySummaryInitial={null} />
        <Toaster />
      </>
    )
    expect(screen.getByText("质量数据不可用")).toBeTruthy()
    expect(screen.queryByText(/94.5%/)).toBeNull()
  })

  it("采购/库存趋势取数失败显中文空态，不回退 demo 假数据", () => {
    renderDashboard()

    expect(screen.getByText("采购趋势")).toBeTruthy()
    expect(screen.getByText("库存趋势")).toBeTruthy()
    expect(screen.getAllByText("数据暂不可用")).toHaveLength(2)
    expect(screen.queryByText("Revenue by Plan")).toBeNull()
  })

  it("shows the four KPI tiles", async () => {
    renderDashboard()

    // Net Revenue and Gross Margin are also the margin summary's headings,
    // for the same figures.
    for (const title of KPI_TITLES) {
      expect((await screen.findAllByText(title)).length).toBeGreaterThan(0)
    }
    for (const value of ["9,263 吨", "88 项", "33 项", "¥5,698.1 万"]) {
      expect((await screen.findAllByText(value)).length).toBeGreaterThan(0)
    }
  })

  // 2026-12-13: 用户要求移除首页缺货模块，运营行只剩供应商资质。
  it("no longer shows the stockout runway chart", async () => {
    renderDashboard()

    expect(await screen.findByText("资质到期提醒")).toBeInTheDocument()
    expect(screen.queryByText("缺货跑道")).not.toBeInTheDocument()
    expect(screen.queryByText("Invoice Queue")).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "New Invoice" })
    ).not.toBeInTheDocument()
    expect(screen.queryByText("缺货补货队列")).not.toBeInTheDocument()
  })

  it("shows the supplier certificates", async () => {
    renderDashboard()

    expect(await screen.findByText("资质到期提醒")).toBeInTheDocument()
    expect(await screen.findByText("宝山钢铁股份有限公司")).toBeInTheDocument()
  })

  it("has no page header row", async () => {
    renderDashboard()
    await screen.findByText("资质到期提醒")

    expect(screen.queryByText("Finance Pulse")).not.toBeInTheDocument()
    expect(
      screen.queryByText("Wednesday, Nov 04, 2026")
    ).not.toBeInTheDocument()
  })

  it("SSR 预取数据首帧即真卡，不重复取首页两块数据", async () => {
    render(
      <>
        <RevenueDashboard kpiInitial={HOME_KPI_STUB} />
        <Toaster />
      </>
    )

    // 同步首帧就能读到真值，不必等 findBy 的异步骨架→内容切换。
    expect(screen.getByText("9,263 吨")).toBeInTheDocument()
    expect(screen.getAllByText("88 项").length).toBeGreaterThan(0)

    const urls = vi
      .mocked(fetch)
      .mock.calls.map(([input]) => String(input))
    expect(urls.some((url) => url.includes("home-kpi"))).toBe(false)
    // 缺货模块已移除；资质仍走客户端取数，降级路径不变；采购趋势已换回 chart-9
    // 原版（假数据、纯前端渲染），不再请求 /api/procurement-trend。
    expect(urls.some((url) => url.includes("cert-alerts"))).toBe(true)
    expect(urls.some((url) => url.includes("procurement-trend"))).toBe(false)
    // 等其余客户端取数落定，避免卸载后 setState 的 act 警告。
    await screen.findByText("宝山钢铁股份有限公司")
  })
})

// 2026-11-17, the developer's request ("сделай также и для страницы
// Dashboard как делали на странице Controls"): every text in Inter at the
// primitives' sizes, 12, 14 and 24px.
describe("Dashboard type", () => {
  // Monospace and the sizes the page does not use.
  const OFF_SCALE =
    '[class*="font-mono"], [class*="text-base"], [class*="text-lg"], [class*="text-xl"], [class*="text-3xl"]'

  it("sets the page in Inter at standard sizes", async () => {
    renderDashboard()
    await screen.findByText("资质到期提醒")

    // chart-36 是 ReUI 原版块，自带 text-xl 的 KPI 字号；本断言管的是首页
    // 自己排的尺寸，原版块内部字号不在管辖范围（wrapper 上的 data-reui-block
    // 标出它）。块外任何 off-scale 依然会让断言失败。
    const ownScale = Array.from(document.querySelectorAll(OFF_SCALE)).filter(
      (element) =>
        !element.closest('[data-reui-block="chart-36"]') &&
        !element.closest('[data-reui-block="chart-50"]')
    )
    expect(ownScale).toHaveLength(0)
  })

  it("brings no off-scale size back in any source file", () => {
    const dir = "features/dashboard/components"
    const files = readdirSync(dir, { recursive: true })
      .map(String)
      .filter((name) => name.endsWith(".tsx") && !name.endsWith(".test.tsx"))
    // 删除未使用的 value-faces.tsx 后目录内还有 19 个非测试 .tsx。
    expect(files.length).toBeGreaterThanOrEqual(19)
    for (const file of files) {
      const source = readFileSync(`${dir}/${file}`, "utf8")
      expect(source, file).not.toMatch(
        /(?<!-)\bfont-mono\b|\btext-(base|lg|xl|3xl)\b|text-\[[\d.]+(px|rem)\]|toggleVariants\(\{\s*size:\s*"sm"/
      )
    }
  })
})
