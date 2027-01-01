import { type ComponentProps } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { CHANNELS, ORDERS, PLANS } from "../data"
import { monthFigures, REFERENCE_MONTH } from "../kpi/data"
import { MARGIN_LINES, MARGIN_TARGET } from "./data"
import { MarginSummary } from "./margin-summary"
import { QUALITY_SUMMARY_STUB } from "./quality-stub"
import { customerProgress, isDisputed, lowestMargin, summarize } from "./selectors"

/** The queue's month to date: the sixteen invoices issued in November. */
const MONTH_INVOICES = ORDERS.filter((order) => order.date >= "2026-11-01")

describe("Margin summary data", () => {
  // The demo catalog still backs the revenue chart; the summary now reads
  // quality figures, but these data helpers stay covered where they are used.
  it("adds its lines up to the KPI row's November", () => {
    const month = monthFigures(REFERENCE_MONTH)
    const { revenue, cost, margin } = summarize(MARGIN_LINES)

    expect(revenue).toBe(month.netRevenue)
    expect(revenue - cost).toBe(month.grossProfit)
    expect(((margin ?? 0) * 100).toFixed(1)).toBe(month.grossMargin.toFixed(1))
    expect(MARGIN_TARGET * 100).toBe(month.marginTarget)
  })

  it("takes every line's revenue from the month's invoices", () => {
    const issued = new Map<string, number>()
    for (const invoice of MONTH_INVOICES) {
      const key = `${invoice.channel} / ${invoice.product}`
      issued.set(key, (issued.get(key) ?? 0) + invoice.amount)
    }
    const lines = new Map(
      MARGIN_LINES.map((line) => [
        `${line.channel} / ${line.plan}`,
        line.revenue,
      ])
    )

    expect(lines).toEqual(issued)
  })

  it("prices the catalog's plans in the catalog's channels", () => {
    const plans = PLANS.map((plan) => plan.product)

    for (const line of MARGIN_LINES) {
      expect(CHANNELS).toContain(line.channel)
      expect(plans).toContain(line.plan)
    }
    for (const channel of CHANNELS) {
      expect(MARGIN_LINES.some((line) => line.channel === channel)).toBe(true)
    }
  })

  it("finds the line under the target with the thinnest margin", () => {
    const lowest = lowestMargin(MARGIN_LINES)

    expect(lowest?.line).toMatchObject({
      plan: "Onboarding Pack",
      channel: "Marketplace",
    })
    expect(((lowest?.margin ?? 0) * 100).toFixed(1)).toBe("58.0")
    expect(
      lowestMargin(MARGIN_LINES.filter((line) => line.channel === "Direct"))
        ?.line.plan
    ).toBe("Advisory Retainer")
    expect(lowestMargin(MARGIN_LINES.slice(0, 2))).toBeNull()
  })

  it("counts collections by customer", () => {
    const rows = customerProgress(MONTH_INVOICES)

    expect(MONTH_INVOICES).toHaveLength(16)
    expect(rows).toHaveLength(16)
    expect(rows.filter((row) => row.paid < row.total)).toHaveLength(7)
    expect(MONTH_INVOICES.filter(isDisputed)).toHaveLength(2)
  })
})

describe("MarginSummary", () => {
  function renderSummary(
    overrides: Partial<ComponentProps<typeof MarginSummary>> = {}
  ) {
    const user = userEvent.setup()
    const props = {
      metrics: QUALITY_SUMMARY_STUB,
      state: "ready" as const,
      onOpenFailures: vi.fn(),
      onOpenDetail: vi.fn(),
      onExport: vi.fn(),
      onCopy: vi.fn(),
      ...overrides,
    } satisfies ComponentProps<typeof MarginSummary>
    render(<MarginSummary {...props} />)
    return { user, props }
  }

  /** Badge 里文字拆成了几段，按整段 textContent 找。 */
  function badge(contents: string) {
    return screen.getByText(
      (_, element) =>
        element?.getAttribute("data-slot") === "badge" &&
        element.textContent?.replace(/\s+/g, " ").trim() === contents
    )
  }

  it("reads the stub's quality rate, batches, categories and failing rows", () => {
    renderSummary()

    expect(screen.getByText("本月亮点")).toBeInTheDocument()
    expect(screen.queryByText("2026年12月 · 采购中心")).not.toBeInTheDocument()
    for (const label of [
      "质量合格率",
      "按品类 · 本月合格率",
      "最低",
      "不合格批次",
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    expect(screen.getByText("94.6%")).toBeInTheDocument()
    expect(screen.getByText("上月 94.8%")).toBeInTheDocument()
    expect(screen.getByText("· 未完月")).toBeInTheDocument()
    expect(screen.getByText("刻度 = 上月 94.8%")).toBeInTheDocument()
    expect(screen.getByText("较上月 -0.2pp")).toBeInTheDocument()
    expect(badge("合格 212 批")).toBeInTheDocument()
    expect(badge("不合格 12 批")).toBeInTheDocument()
    expect(badge("共 224 批")).toBeInTheDocument()
    for (const category of ["碳钢盘条", "不锈钢丝", "矿石粉", "铁合金粉"]) {
      expect(screen.getByText(category)).toBeInTheDocument()
    }
    expect(screen.getByText("化工粉料")).toBeInTheDocument()
    expect(screen.getByText("· 27 批")).toBeInTheDocument()
    expect(screen.getByText("77.8%")).toBeInTheDocument()
    expect(
      screen.getByRole("progressbar", {
        name: "合格率 94.6%，上月 94.8%",
      })
    ).toBeInTheDocument()
    // 不合格批次三列表格：批次号 / 材料 / 不合格项（缺项显示破折号）。
    for (const cell of [
      "A67373",
      "萤石",
      "失重（100）°C ×（1）h",
      "A68251",
      "钾水玻璃",
      "YA66200",
    ]) {
      expect(screen.getByText(cell)).toBeInTheDocument()
    }
    expect(screen.getAllByText("钼铁(药B)").length).toBeGreaterThan(0)
    expect(screen.getAllByText("粒度").length).toBeGreaterThan(0)
    expect(screen.getByText("—")).toBeInTheDocument()
    expect(screen.getByText("共 12 批，显示前 6 条")).toBeInTheDocument()
    // 一卡一主题：footer 不再重复采购额环比；不合格区不再重复「查看全部」。
    expect(screen.queryByText(/采购额环比/)).toBeNull()
    expect(screen.queryByText("查看全部")).toBeNull()
  })

  it("hides the partial-month mark when the month is complete", () => {
    renderSummary({
      metrics: { ...QUALITY_SUMMARY_STUB, momPartial: false },
    })

    expect(screen.queryByText("· 未完月")).not.toBeInTheDocument()
  })

  it("walks to the quality page from a category row and the footer", async () => {
    const { user, props } = renderSummary()

    await user.click(screen.getByRole("button", { name: /不锈钢丝/ }))
    expect(props.onOpenDetail).toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "查看明细" }))
    expect(props.onOpenDetail).toHaveBeenCalledTimes(2)
  })

  it("shows an empty state when the month has no failing batches", () => {
    renderSummary({
      metrics: { ...QUALITY_SUMMARY_STUB, failBatches: [] },
    })

    expect(screen.getByText("本月无不合格批次")).toBeInTheDocument()
  })

  it("零批次时显示「—」且不显示较上月差值", () => {
    renderSummary({
      metrics: {
        ...QUALITY_SUMMARY_STUB,
        rate: null,
        prevRate: null,
        diff: null,
        pass: 0,
        fail: 0,
        batches: 0,
        categories: [],
        lowest: null,
        failBatches: [],
      },
    })

    expect(screen.getAllByText("—").length).toBeGreaterThan(0)
    expect(screen.getByText("上月 —")).toBeInTheDocument()
    expect(screen.queryByText(/较上月/)).not.toBeInTheDocument()
    expect(screen.getByText("无上月基准")).toBeInTheDocument()
  })

  it("stands in while the month loads or fails", () => {
    const { props } = renderSummary({ state: "loading" })

    expect(
      screen.getAllByRole("status", { name: "Loading summary" })
    ).toHaveLength(1)
    expect(screen.getByRole("button", { name: "查看明细" })).toBeInTheDocument()
    expect(props.onOpenDetail).not.toHaveBeenCalled()
  })
})
