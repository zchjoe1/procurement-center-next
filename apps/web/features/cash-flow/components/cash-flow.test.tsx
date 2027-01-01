import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Toaster } from "sonner"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import {
  MONTHS as KPI_MONTHS,
  REFERENCE_MONTH,
  runwayOf,
} from "@/features/dashboard/components/kpi/data"
import {
  CHART_MONTHS,
  OPEN_MONTH,
  REVENUE,
} from "@/features/dashboard/components/revenue/data"

import CashFlowPage from "@/app/(app)/inventory/product/page"

import {
  breakdownOf,
  bridgeOf,
  formatMoney,
  periodsOf,
  statsOf,
  summaryOf,
  windowCaption,
} from "./cashflow"
import { Chart } from "./chart"
import { MONTHS, OPENING_BALANCE, RANGES, RESERVE_FLOOR } from "./data"

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0)

/** "2026-11" for Nov 1, 2026: the key this page's months carry. */
const monthKeyOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`

const kpiMonth = (key: string) =>
  KPI_MONTHS.find((item) => monthKeyOf(item.month) === key)

describe("Cash flow data", () => {
  // The Dashboard's month, November 2026, is under way on Nov 04; the page
  // charts closed months only.
  it("runs to the last closed month", () => {
    expect(MONTHS).toHaveLength(24)
    expect(MONTHS[0].key).toBe("2024-11")
    expect(MONTHS[MONTHS.length - 1].key).toBe("2026-10")
    expect(monthKeyOf(REFERENCE_MONTH)).toBe("2026-11")
    expect(windowCaption("12m")).toBe("Nov 2025 to Oct 2026")
    expect(windowCaption("6m")).toBe("May to Oct 2026")
    expect(windowCaption("ytd")).toBe("Jan to Oct 2026")
  })

  // Every closed month on the KPI row: its cash is this page's closing
  // balance and its burn this page's cash out. November is the KPI row's
  // month in progress and the months after it its plan; neither is charted.
  it("reads the KPI row's cash and burn in every month they share", () => {
    let balance = OPENING_BALANCE
    const ledger = new Map(
      MONTHS.map((row) => {
        const cashOut = sum(Object.values(row.outflows))
        balance += sum(Object.values(row.inflows)) - cashOut
        return [row.key, { cash: balance, burn: cashOut }]
      })
    )
    const shared = KPI_MONTHS.filter((item) => item.month < REFERENCE_MONTH)

    expect(shared).toHaveLength(12)
    for (const item of shared) {
      const key = monthKeyOf(item.month)

      expect({ key, ...ledger.get(key) }).toEqual({
        key,
        cash: item.cash,
        burn: item.burn,
      })
    }
  })

  it("plots the KPI row's month-end cash", () => {
    for (const period of periodsOf("12m", "month")) {
      expect(period.balance).toBe(kpiMonth(period.key)?.cash)
      expect(-period.outflow).toBe(kpiMonth(period.key)?.burn)
    }
    expect(formatMoney(statsOf("12m").closing)).toBe("$2.38M")
  })

  // Cash in from customers is the month's net revenue as the Dashboard
  // books it, to the dollar.
  it("takes in the KPI row's net revenue every month", () => {
    for (const period of periodsOf("12m", "month")) {
      expect(period.inflows.subscriptions + period.inflows.services).toBe(
        kpiMonth(period.key)?.netRevenue
      )
    }
  })

  // Subscriptions are the Growth, Starter and Scale plans, services the
  // Onboarding Pack and Advisory Retainer, as the revenue chart has them.
  it("splits each charted month as the revenue chart's plans", () => {
    const closed = CHART_MONTHS.filter((month) => month !== OPEN_MONTH)

    expect(closed).toEqual([
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
    ])
    for (const month of closed) {
      const index = CHART_MONTHS.indexOf(month)
      const period = periodsOf("12m", "month").find(
        (item) => item.key === month
      )!

      expect(period.inflows.subscriptions).toBe(
        REVENUE.growth[index] + REVENUE.starter[index] + REVENUE.scale[index]
      )
      expect(period.inflows.services).toBe(
        REVENUE.onboarding[index] + REVENUE.advisory[index]
      )
    }
  })

  // November's cash on hand, on Nov 04, starts from October's close: the
  // month's subscriptions bill in its first days.
  it("hands the Dashboard's November on from October's close", () => {
    const october = kpiMonth("2026-10")!
    const november = kpiMonth("2026-11")!

    expect(statsOf("12m").closing).toBe(october.cash)
    expect(november.cash - october.cash).toBe(30_000)
  })

  // Cover is closing cash over the latest month's burn, the Cash Runway
  // tile's formula, so October reads the same months on both pages.
  it("reads cover as the Cash Runway tile does for the same month", () => {
    const october = kpiMonth("2026-10")!

    expect(runwayOf(october)).toBe(18.3)
    for (const range of RANGES) {
      const stats = statsOf(range.value)

      expect(stats.latestBurn).toBe(october.burn)
      expect(stats.cover.toFixed(1)).toBe(runwayOf(october).toFixed(1))
    }
  })

  // The Cash Runway tile's headline and its move on the month stay as they
  // were: 18.4 months, up 0.1 on October.
  it("keeps the Dashboard's runway at 18.4 months, up 0.1", () => {
    expect(runwayOf(kpiMonth("2026-11")!)).toBe(18.4)
    expect(runwayOf(kpiMonth("2026-10")!)).toBe(18.3)
  })

  it("keeps year to date to the closed months of this year", () => {
    const ytd = RANGES.find((range) => range.value === "ytd")
    const keys = periodsOf("ytd", "month").map((period) => period.key)

    expect(ytd?.months).toBe(10)
    expect(keys[0]).toBe("2026-01")
    expect(keys[keys.length - 1]).toBe("2026-10")
  })

  it("adds every month's items up to its columns", () => {
    for (const period of periodsOf("12m", "quarter")) {
      expect(sum(Object.values(period.inflows))).toBe(period.inflow)
      expect(sum(Object.values(period.outflows))).toBe(-period.outflow)
    }
  })

  it("sums the window up in one sentence", () => {
    expect(summaryOf("12m")).toBe(
      "Cash flow, last 12 months (Nov 2025 to Oct 2026): $1.52M in, $1.51M out, net +$5K against −$120K in the prior 12 months. Closing cash $2.38M, gross burn $126K a month on average (18.3 months of cover at the latest month's $130K). Low point $2.32M on Mar 2026, $118K over the $2.2M reserve."
    )
  })
})

// On the Dashboard's figures revenue runs close to burn, so the year nets a
// little ahead, on interest, and beats the year before by far; rising burn is
// the one red badge, as on reui.io. The winter months, when revenue dips,
// and October dip below zero.
describe("Cash flow tones", () => {
  for (const range of RANGES) {
    it(`reads ${range.label.toLowerCase()} as a cash-positive window`, () => {
      const stats = statsOf(range.value)

      expect(stats.closingChange).toBeGreaterThan(0)
      expect(stats.net).toBeGreaterThan(0)
      expect(stats.netDelta).toBeGreaterThan(0)
      expect(stats.burnChange).toBeGreaterThan(0)
      expect(stats.headroom).toBeGreaterThan(0)
    })
  }

  it("dips below zero where revenue does", () => {
    const negative = (key: Parameters<typeof periodsOf>[0]) =>
      periodsOf(key, "month")
        .filter((period) => period.net < 0)
        .map((period) => period.key)

    expect(negative("12m")).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-10",
    ])
    expect(negative("6m")).toEqual(["2026-10"])
  })

  it("never closes a month under the reserve floor", () => {
    for (const period of periodsOf("12m", "month")) {
      expect(period.balance).toBeGreaterThan(RESERVE_FLOOR)
    }
  })

  it("bridges the opening to the closing", () => {
    const { opening, steps } = bridgeOf("12m", "month")
    const close = steps[steps.length - 1]

    expect(opening).toBe(statsOf("12m").opening)
    expect(close.to).toBe(statsOf("12m").closing)
    expect(steps.filter((step) => step.to < step.from)).toHaveLength(6)
  })

  // The chart reads `level` by name (the connector's dataKey), which no type
  // check or unused-code scan can see.
  it("carries the level the waterfall's connector runs on", () => {
    const { opening, steps } = bridgeOf("12m", "month")

    for (const step of steps) expect(step.level).toBe(step.to - opening)
  })

  // Largest first, in the block's own order on both sides.
  it("splits cash in mostly to subscriptions and cash out to payroll", () => {
    const { inflows, outflows } = breakdownOf("12m")

    expect(inflows.map((line) => line.key)).toEqual([
      "subscriptions",
      "services",
      "interest",
    ])
    expect(outflows.map((line) => line.key)).toEqual([
      "payroll",
      "overhead",
      "vendors",
    ])
  })
})

// The Toaster is the app layout's, mounted here so a test can read a toast
// and press its Undo. The plot itself waits for a measured width, which jsdom
// never reports, so a view is read off its legend and its screen-reader list.
function renderChart() {
  const user = userEvent.setup()
  render(
    <>
      <Chart />
      <Toaster />
    </>
  )
  return { user }
}

type User = ReturnType<typeof userEvent.setup>

/** Opens a toolbar menu by its trigger's name. */
async function openMenu(user: User, trigger: string | RegExp) {
  // A menu closed with Escape may still be on its way out; wait for it, or
  // the new menu's lookup can land on the old one.
  await menuClosed()
  await user.click(screen.getByRole("button", { name: trigger }))
  return screen.findByRole("menu")
}

/** Waits out a picked menu, whose options repeat the page's captions. */
const menuClosed = () =>
  waitFor(() => expect(screen.queryByRole("menu")).toBeNull())

async function chooseSelect(user: User, trigger: string | RegExp, option: RegExp) {
  await user.click(screen.getByRole("combobox", { name: trigger }))
  await user.click(await screen.findByRole("option", { name: option }))
}

async function runAction(user: User, action: string) {
  const menu = await openMenu(user, "More actions")
  await user.click(within(menu).getByRole("menuitem", { name: action }))
  await menuClosed()
}

/** A row of the plot's screen-reader list, by its caption. */
const periodRow = (caption: string) =>
  screen.queryByText((_, element) =>
    Boolean(
      element?.tagName === "LI" &&
      element.textContent?.startsWith(`${caption}:`)
    )
  )

describe("Chart", () => {
  // jsdom has no Web Animations API. A new range, granularity or view fades
  // the plot in with getAnimations() and animate(), so both are no-ops here.
  beforeAll(() => {
    if (typeof Element.prototype.getAnimations !== "function") {
      Object.defineProperty(Element.prototype, "getAnimations", {
        configurable: true,
        value: () => [],
      })
    }
    if (typeof Element.prototype.animate !== "function") {
      Object.defineProperty(Element.prototype, "animate", {
        configurable: true,
        value: () => ({ cancel: () => {} }),
      })
    }
  })

  // The toolbar sits at the header's right edge by its own width, so on a
  // slow device its first group stepped left as the others arrived.
  it("holds the toolbar until its last group has arrived", () => {
    renderChart()

    const toolbar = screen.getByRole("group", { name: "Cash flow scope" })
      .parentElement as HTMLElement
    expect(toolbar.className).toContain(
      "[&:not(:has(>[data-toolbar-end]))]:invisible"
    )
    expect(toolbar.lastElementChild).toHaveAttribute("data-toolbar-end")
    expect(toolbar.lastElementChild).toHaveAttribute("hidden")
  })

  it("opens on the last 12 months, monthly", () => {
    renderChart()

    expect(screen.getByText("Cash Flow")).toBeInTheDocument()
    expect(screen.queryByText("Nov 2025 to Oct 2026")).not.toBeInTheDocument()
    expect(
      screen.getByRole("combobox", { name: "Range: Last 12 months" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("combobox", { name: "Granularity: Monthly" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Chart View: Flows" })
    ).toBeInTheDocument()
    expect(periodRow("Nov 2025")).toBeInTheDocument()
    expect(periodRow("Oct 2026")).toHaveTextContent(
      "Oct 2026: $124K in, $130K out, net −$6K, balance $2.38M"
    )
    expect(periodRow("Nov 2026")).not.toBeInTheDocument()
  })

  it("reads Margin's figures in the stat strip", () => {
    renderChart()

    expect(screen.getByText("$2.38M")).toBeInTheDocument()
    expect(screen.getByText("+0.2%")).toBeInTheDocument()
    expect(screen.getByText("From $2.37M on Nov 1, 2025")).toBeInTheDocument()
    expect(screen.getByText("+$5K")).toBeInTheDocument()
    expect(screen.getByText("+$125K")).toBeInTheDocument()
    expect(
      screen.getByText("−$120K in the prior 12 months")
    ).toBeInTheDocument()
    expect(screen.getByText("+14.6%")).toBeInTheDocument()
    expect(screen.getByText("18.3 months of cash cover")).toBeInTheDocument()
    expect(screen.getByText("$2.32M")).toBeInTheDocument()
    expect(screen.getByText("Mar 2026, $118K over reserve")).toBeInTheDocument()
  })

  it("统计条用 ReUI KPI 卡承载四个指标", () => {
    renderChart()

    for (const label of ["Closing Cash", "Net Cash Flow", "Gross Burn", "Low Point"]) {
      expect(screen.getByText(label).closest('[data-slot="frame"]')).not.toBeNull()
    }
    expect(document.querySelectorAll('[data-slot="icon-tile"]').length).toBeGreaterThanOrEqual(5)
  })

  it("breaks cash in and out down by line", () => {
    renderChart()

    for (const label of [
      "Subscriptions",
      "Services",
      "Interest",
      "Payroll",
      "Vendors",
      "Overhead and Tax",
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    expect(screen.getByText("$1.52M")).toBeInTheDocument()
    expect(screen.getByText("$1.51M")).toBeInTheDocument()
  })

  it("switches the range and compares it with its own prior window", async () => {
    const { user } = renderChart()

    await chooseSelect(user, "Range: Last 12 months", /^Last 6 months/)

    expect(
      screen.getByRole("combobox", { name: "Range: Last 6 months" })
    ).toBeInTheDocument()
    expect(periodRow("May 2026")).toBeInTheDocument()
    expect(periodRow("Apr 2026")).not.toBeInTheDocument()
    expect(
      screen.getByText(
        `From ${formatMoney(statsOf("6m").opening)} on May 1, 2026`
      )
    ).toBeInTheDocument()
    expect(screen.getByText(/in the prior 6 months$/)).toBeInTheDocument()

    await chooseSelect(user, "Range: Last 6 months", /^Year to date/)

    expect(screen.getByText(/a year earlier$/)).toBeInTheDocument()
    // The cover reads the same month whichever window is open.
    expect(screen.getByText("18.3 months of cash cover")).toBeInTheDocument()
  })

  it("folds the months into calendar quarters", async () => {
    const { user } = renderChart()

    await chooseSelect(user, "Granularity: Monthly", /^Quarterly/)

    expect(
      screen.getByRole("combobox", { name: "Granularity: Quarterly" })
    ).toBeInTheDocument()
    for (const quarter of ["Q4 2025", "Q1 2026", "Q2 2026", "Q3 2026"]) {
      expect(periodRow(quarter)).toBeInTheDocument()
    }
    // October alone opens Q4 2026, closing on October's balance.
    expect(periodRow("Q4 2026")).toHaveTextContent(/balance \$2\.38M$/)
    expect(periodRow("Nov 2025")).not.toBeInTheDocument()
  })

  it("bridges the opening to the closing in the waterfall", async () => {
    const { user } = renderChart()

    await user.click(screen.getByRole("button", { name: "Chart View: Waterfall" }))

    expect(
      screen.getByRole("button", { name: "Chart View: Waterfall" })
    ).toBeInTheDocument()
    for (const key of ["Increase", "Decrease", "Net Change"]) {
      expect(screen.getByText(key)).toBeInTheDocument()
    }
    expect(screen.getByText("Opening $2.37M")).toBeInTheDocument()
    expect(periodRow("Closing, Oct 2026")).toHaveTextContent(
      "Closing, Oct 2026: +$5K, from $2.37M to $2.38M"
    )

    // The series layers belong to Flows; only the reserve stays on offer.
    const menu = await openMenu(user, "Display options")
    for (const layer of ["Cash In", "Cash Out", "Net Flow", "Cash Balance"]) {
      const item = within(menu).getByRole("menuitemcheckbox", {
        name: new RegExp(`^${layer}`),
      })
      expect(item).toHaveTextContent("Flows only")
      expect(item).toHaveAttribute("aria-disabled", "true")
    }
    expect(
      within(menu).getByRole("menuitemcheckbox", { name: "Reserve Floor" })
    ).not.toHaveAttribute("aria-disabled", "true")
  })

  it("keeps the last series on show", async () => {
    const { user } = renderChart()
    const menu = await openMenu(user, "Display options")
    const layer = (name: string) =>
      within(menu).getByRole("menuitemcheckbox", { name })

    // A layer toggle leaves the menu open.
    await user.click(layer("Cash In"))
    await user.click(layer("Cash Out"))
    await user.click(layer("Net Flow"))

    expect(layer("Cash In")).toHaveAttribute("aria-checked", "false")
    expect(layer("Cash Balance")).toHaveAttribute("aria-checked", "true")
    expect(layer("Cash Balance")).toHaveAttribute("aria-disabled", "true")
    // The reserve is not a series, so it can still go.
    expect(layer("Reserve Floor")).not.toHaveAttribute("aria-disabled", "true")
    expect(screen.queryByText("Net Flow")).toBeInTheDocument()

    await user.click(layer("Net Flow"))

    expect(layer("Cash Balance")).not.toHaveAttribute("aria-disabled", "true")
  })

  describe("exports", () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    // jsdom has no object URLs and does not navigate, so the link's click is
    // caught and the Blob read back.
    it("downloads the view as a CSV, with every line item", async () => {
      const created: Blob[] = []
      const clicked: string[] = []
      const original = {
        create: URL.createObjectURL,
        revoke: URL.revokeObjectURL,
      }
      URL.createObjectURL = (blob: Blob) => {
        created.push(blob)
        return "blob:cashflow"
      }
      URL.revokeObjectURL = () => {}
      vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
        function (this: HTMLAnchorElement) {
          clicked.push(this.download)
        }
      )

      try {
        const { user } = renderChart()
        await runAction(user, "Download CSV")

        expect(clicked).toEqual(["cashflow-12m-monthly.csv"])
        expect(await screen.findByText("CSV downloaded")).toBeInTheDocument()
        expect(
          screen.getByText(
            "cashflow-12m-monthly.csv, 12 months with line items."
          )
        ).toBeInTheDocument()

        const lines = (
          await new Promise<string>((resolve) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result))
            reader.readAsText(created[0])
          })
        ).split("\n")
        expect(lines[0]).toBe(
          "period,subscriptions,services,interest,cash_in,payroll,vendors,office,marketing,taxes,cash_out,net_flow,closing_balance"
        )
        expect(lines).toHaveLength(13)
        expect(lines[12]).toBe(
          "Oct 2026,80370,33480,10000,123850,78000,23000,9000,20000,0,130000,-6150,2380000"
        )
      } finally {
        URL.createObjectURL = original.create
        URL.revokeObjectURL = original.revoke
      }
    })

    it("copies the table and the summary", async () => {
      const { user } = renderChart()

      await runAction(user, "Copy as Table")

      expect(await screen.findByText("Table copied")).toBeInTheDocument()
      expect(
        screen.getByText("12 months, ready to paste into a sheet.")
      ).toBeInTheDocument()
      expect(await navigator.clipboard.readText()).toMatch(
        /^period\tsubscriptions\t/
      )

      await runAction(user, "Copy Summary")

      expect(await screen.findByText("Summary copied")).toBeInTheDocument()
      expect(await navigator.clipboard.readText()).toBe(summaryOf("12m"))
    })

    it("says so when the browser blocks the clipboard", async () => {
      const { user } = renderChart()
      vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
        new Error("blocked")
      )

      await runAction(user, "Copy Summary")

      expect(await screen.findByText("Copy failed")).toBeInTheDocument()
      expect(
        screen.getByText("The browser blocked clipboard access.")
      ).toBeInTheDocument()
    })
  })

  it("resets the view, and Undo brings it back", async () => {
    const { user } = renderChart()

    // Nothing to reset on the default view.
    let menu = await openMenu(user, "More actions")
    expect(
      within(menu).getByRole("menuitem", { name: "Reset View" })
    ).toHaveAttribute("aria-disabled", "true")
    await user.keyboard("{Escape}")

    await chooseSelect(user, "Range: Last 12 months", /^Last 6 months/)
    await user.click(screen.getByRole("button", { name: "Chart View: Waterfall" }))
    await runAction(user, "Reset View")

    expect(
      screen.getByRole("combobox", { name: "Range: Last 12 months" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Chart View: Flows" })
    ).toBeInTheDocument()
    const toast = (
      await screen.findByText("Flows, last 12 months, monthly.")
    ).closest<HTMLElement>("[data-sonner-toast]")!
    expect(within(toast).getByText("View reset")).toBeInTheDocument()

    await user.click(within(toast).getByRole("button", { name: "Undo" }))

    expect(
      screen.getByRole("combobox", { name: "Range: Last 6 months" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Chart View: Waterfall" })
    ).toBeInTheDocument()
    menu = await openMenu(user, "More actions")
    expect(
      within(menu).getByRole("menuitem", { name: "Reset View" })
    ).not.toHaveAttribute("aria-disabled", "true")
  })
})

// 产品库存页与材料库存页共用同一套 Project Budget 版式（ReUI
// data-grid-advanced-27），只靠标题与副标题区分 —— 两页的字段相同，
// 差别在「原材料」与「成品」这个口径上。
describe("产品库存页", () => {
  it("用库存口径的标题渲染 Project Budget 版式", async () => {
    // CashFlowPage 是 async Server Component：先把 Promise 解析成元素再 render。
    // 直接 render(<CashFlowPage />) 在 jsdom 里只会得到空 <div />。
    await act(async () => {
      render(await CashFlowPage())
    })

    expect(
      screen.getByRole("heading", { name: "产品库存", level: 1 })
    ).toBeInTheDocument()
    expect(
      screen.queryByText("成品现存数量、安全库存与出库情况")
    ).not.toBeInTheDocument()
    // 列头是库存字段（安全库存 / 现存数量 / 缺口），不再是催收表那套
    // （材料名称 / 到货待检 / 批号）——那套已随 Invoice Manager 一起下线。
    expect(screen.getAllByText("安全库存").length).toBeGreaterThan(0)
    // 列名跟随库存页统一口径：是「现存量」，不是早期催收表的「现存数量」。
    expect(screen.getAllByText("现存量").length).toBeGreaterThan(0)
    // 2026-11-28: 顶部库存卡片保留 ReUI 原版的「到货待检」卡，但表格列头
    // 不再用催收表那套字段——只在表格范围内断言，不误伤卡片。
    const table = screen.getByRole("table")
    expect(within(table).queryByText("到货待检")).not.toBeInTheDocument()
  })
})
