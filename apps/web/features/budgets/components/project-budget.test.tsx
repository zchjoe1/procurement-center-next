import { readdirSync, readFileSync } from "node:fs"

import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { Toaster } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { USER } from "@/components/app-shell/data"

import {
  budgetOf,
  figuresOf,
  forecastOf,
  overUnderOf,
  shortfallOf,
  spendOf,
} from "./budget-math"
import {
  forecastEndOf,
  groupSummaryOf,
  lineHealthOf,
  windowOf,
} from "./burn-math"
import type { InventoryRowsPayload } from "./inventory-data"
import {
  CHANGES,
  CURRENT_USER,
  IN_HOUSE_IDS,
  LINES,
  PEOPLE,
  PROJECT,
  RESERVE,
  TODAY,
  WORKSTREAM_IDS,
  WORKSTREAMS,
} from "./data"
import { formatMoney } from "./format"
import { decisionSchemaFor, lineSchema } from "./form-schemas"
import { NEW_LINE } from "./line-form-fields"
import { ProjectBudget } from "./project-budget"
import { FIELD_LABEL_LINE, HEADER_ROW, NUMBER_TEXT } from "./value-faces"

// recharts' ResponsiveContainer measures itself with getBoundingClientRect on
// mount, and jsdom lays nothing out, so the line sheet's chart measures 0x0
// and recharts warns on each render. Only chart containers get a size; every
// other element measures as jsdom has it.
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

// The grid's scroll area settles in an effect after mount; the async act lets
// it, so no state update lands outside a test's await. The Toaster is the
// app layout's, mounted here so a test can read a toast and press its Undo.
async function renderBudget() {
  const user = userEvent.setup()
  await act(async () => {
    render(
      <>
        <ProjectBudget />
        <Toaster />
      </>
    )
  })
  return { user }
}

/** The four health tiles, as a screen reader hears them. */
const tilesOf = () =>
  within(screen.getByRole("region", { name: "库存健康度", hidden: true }))
    .getAllByRole("article", { hidden: true })
    .map((tile) => tile.getAttribute("aria-label") ?? "")

/** A refused control: marked invalid, as is the Field around it. */
function expectRefused(control: HTMLElement) {
  expect(control).toHaveAttribute("aria-invalid", "true")
  expect(control.closest('[data-slot="field"]')).toHaveAttribute(
    "data-invalid",
    "true"
  )
}

/** A stepper's input marks its whole group, the box that draws the state. */
const groupOf = (input: HTMLElement) =>
  input.closest<HTMLElement>('[data-slot="number-field-group"]')!

/** A stepper's plus or minus button. */
const stepperOf = (input: HTMLElement, slot: "increment" | "decrement") =>
  groupOf(input).querySelector(`[data-slot="number-field-${slot}"]`)

/** Each grid row's text, top to bottom. */
const rowsOf = () =>
  within(screen.getByRole("table", { hidden: true }))
    .getAllByRole("row", { hidden: true })
    .map((row) => row.textContent ?? "")

describe("Budget data", () => {
  it("adds its 22 lines up to the tiles' figures", () => {
    expect(LINES).toHaveLength(22)
    expect(new Set(LINES.map((line) => line.id)).size).toBe(22)
    expect(figuresOf(LINES)).toEqual({
      budget: 291390,
      actual: 110800,
      forecast: 290550,
    })
  })

  // Overruns are the exception: three lines, well inside the reserve, on a
  // project forecast to land just under its budget.
  it("puts three lines over budget, inside the reserve", () => {
    const over = LINES.filter((line) => overUnderOf(line) < 0)
    const atRisk = over.reduce((sum, line) => sum + shortfallOf(line), 0)

    expect(over.map((line) => line.name)).toEqual([
      "Design system",
      "Plan catalog",
      "Catalog clean-up",
    ])
    expect(atRisk).toBe(6400)
    expect(RESERVE - atRisk).toBe(22210)
    expect(
      overUnderOf(LINES.find((line) => line.name === "Plan catalog")!)
    ).toBe(-4800)
  })

  // What the grid paints: red for a line or workstream over its budget, amber
  // for money running ahead of time, blue on track, green done, grey not
  // started. Red stays on the three overruns and on Data Migration alone.
  it("keeps red to the overruns and their one workstream", () => {
    const tally: Record<string, number> = {}
    for (const line of LINES) {
      const health = lineHealthOf(line)
      tally[health] = (tally[health] ?? 0) + 1
    }

    expect(tally).toEqual({ over: 3, ahead: 2, ok: 4, done: 5, idle: 8 })
    expect(
      WORKSTREAM_IDS.map(
        (id) =>
          groupSummaryOf(LINES.filter((line) => line.workstream === id))?.health
      )
    ).toEqual(["done", "ok", "ok", "ok", "over", "idle"])
  })

  // The demo's day is the Dashboard's, Nov 04, 2026; nothing is billed or
  // logged after it, and nothing before the budget was approved.
  it("bills and logs nothing after the demo's day", () => {
    expect(TODAY).toBe("2026-11-04")
    for (const line of LINES) {
      expect(line.start <= line.end).toBe(true)
      for (const entry of spendOf(line)) {
        expect(entry.day <= TODAY).toBe(true)
      }
    }
    for (const change of CHANGES) {
      expect(change.day >= PROJECT.approved).toBe(true)
      expect(change.day <= TODAY).toBe(true)
    }
  })

  it("bills each line's spend to date in full", () => {
    for (const line of LINES) {
      const billed = spendOf(line).reduce((sum, entry) => sum + entry.amount, 0)
      expect(billed).toBe(figuresOf([line]).actual)
    }
  })

  // The schedule column is the block's eight months: no line runs past March.
  it("keeps the schedule to August through March", () => {
    const schedule = windowOf(LINES)

    expect(schedule.start).toBe("2026-08-01")
    expect(schedule.end).toBe("2027-04-01")
    expect(schedule.months).toHaveLength(8)
    expect(LINES.map(forecastEndOf).sort().at(-1)).toBe("2027-03-31")
  })

  // A forecast note quotes the move it made; the rules must still agree.
  it("quotes each re-forecast as the rules compute it", () => {
    const forecasts = CHANGES.filter((change) => change.kind === "forecast")

    expect(forecasts).toHaveLength(5)
    for (const change of forecasts) {
      const line = LINES.find((item) => item.id === change.lineId)!
      expect(change.detail).toBe(
        `${formatMoney(budgetOf(line))} to ${formatMoney(forecastOf(line))}`
      )
    }
  })

  it("writes as the signed-in account", () => {
    expect(PEOPLE[CURRENT_USER].name).toBe(USER.name)
    expect(PEOPLE[CURRENT_USER].avatar).toBe(USER.avatar)
  })

  // The in-house lines belong to Margin's own finance team, the people the
  // header's notifications and the other pages name.
  it("gives the in-house lines to Margin's team", () => {
    expect(IN_HOUSE_IDS.map((id) => PEOPLE[id].name)).toEqual([
      "Priya Shah",
      "Anika Rao",
      "James Whitaker",
    ])
    expect(
      LINES.filter((line) => line.ownerId).map((line) => [
        line.name,
        PEOPLE[line.ownerId!].name,
      ])
    ).toEqual([
      ["Catalog clean-up", "Priya Shah"],
      ["QA and regression", "Anika Rao"],
      ["Staff training", "James Whitaker"],
    ])
    // Whoever logged a change is one of the people the budget knows.
    for (const change of CHANGES) {
      expect(PEOPLE[change.by]).toBeDefined()
    }
  })
})

describe("ProjectBudget", () => {
  it("names the budget and its project", async () => {
    await renderBudget()

    expect(screen.getByText("Project Budget")).toBeInTheDocument()
    expect(screen.getByText(PROJECT.name)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Add Line" })).toBeInTheDocument()
  })

  // A tile's bars are drawn in a box of their final width from the first
  // paint: on a slow device they arrived one by one and the box stepped left
  // as it grew (sixth stability audit, 2026-11-17).
  it("sizes each tile's bars before they arrive", async () => {
    await renderBudget()

    const health = screen.getByRole("region", { name: "库存健康度" })
    const boxes = [
      ...health.querySelectorAll<HTMLElement>("span.h-8.items-end"),
    ]
    expect(boxes.length).toBeGreaterThan(0)
    for (const box of boxes) {
      const bars = box.children.length
      // jsdom folds the calc: a quarter rem a bar, an eighth a gap.
      expect(box.style.width).toBe(
        `calc(${bars * 0.25 + Math.max(0, bars - 1) * 0.125}rem)`
      )
    }
  })

  it("reads the budget's health on four tiles", async () => {
    await renderBudget()

    const health = screen.getByRole("region", { name: "库存健康度" })
    const tiles = within(health)
      .getAllByRole("article")
      .map((tile) => tile.getAttribute("aria-label"))

    // 2026-11-28: 四卡喂假数据（kpi-stub），不再随表格 line 变化。
    expect(tiles).toEqual([
      "现存量: 9,263 吨, 持平 较昨日, 82% 达安全库存",
      "需补货: 88 项, 22 项缺货 · 66 项不足, 1,191.7 吨 缺口合计",
      "到货待检: 186 吨, 17 批在途, 17% 占预计入库",
      "出库数量: 5,670 吨, 本月, 61% 占现存量",
    ])
  })

  const inventoryPayload = (): InventoryRowsPayload => ({
    rows: [
      {
        id: 1,
        code: "A001",
        name: "测试物料",
        spec: "",
        category: "",
        qty: 10,
        safety: 5,
        gap: 0,
        batch: 0,
        lot: "",
        outQty: 0,
        outPrevMonth: 0,
        pending: 0,
        status: "ok",
      },
    ],
    total: 1,
    page: 1,
    pageSize: 50,
    pages: 1,
    categories: [],
    summary: {
      total: 1,
      stockQty: 11093.627,
      safetyQty: 5602.3,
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
    },
    updatedAt: null,
    fetchedAt: "2026-12-01T00:00:00Z",
  })

  it("产品库存页第三卡是安全库存并显示真数值", async () => {
    await act(async () => {
      render(<ProjectBudget inventory initialData={inventoryPayload()} />)
    })
    const tiles = within(screen.getByRole("region", { name: "库存健康度" }))
      .getAllByRole("article")
      .map((tile) => tile.getAttribute("aria-label"))
    expect(tiles[2]).toContain("安全库存: 5,602.3 吨")
    expect(tiles[2]).toContain("安全库存合计")
    expect(tiles[2]).toContain("占现存量")
  })

  it("原材料库存页第三卡仍是到货待检", async () => {
    await act(async () => {
      render(
        <ProjectBudget inventory material initialData={inventoryPayload()} />
      )
    })
    const tiles = within(screen.getByRole("region", { name: "库存健康度" }))
      .getAllByRole("article")
      .map((tile) => tile.getAttribute("aria-label"))
    expect(tiles[2]).toContain("到货待检")
    expect(tiles[2]).not.toContain("安全库存:")
  })

  it("产品库存页无汇总数据时第三卡显示安全库存且读数留空", async () => {
    await act(async () => {
      render(<ProjectBudget inventory demoInventory />)
    })
    const tiles = within(screen.getByRole("region", { name: "库存健康度" }))
      .getAllByRole("article")
      .map((tile) => tile.getAttribute("aria-label"))
    expect(tiles[2]).toBe("安全库存: —, 安全库存合计, — 占现存量")
  })

  it("lists every workstream with its lines' total under it", async () => {
    await renderBudget()

    const grid = screen.getByRole("table")
    for (const id of WORKSTREAM_IDS) {
      expect(within(grid).getByText(WORKSTREAMS[id].label)).toBeInTheDocument()
    }
    // Workstreams with open work start open; their lines show.
    expect(within(grid).getByText("Portal theme build")).toBeInTheDocument()
    expect(within(grid).getByText("Plan catalog")).toBeInTheDocument()
    // Discovery is done and starts folded.
    expect(within(grid).queryByText("Discovery workshops")).toBeNull()

    const total = within(grid).getByText("Total").closest("tr")!
    expect(within(total).getByText("$291,390")).toBeInTheDocument()
    expect(within(total).getByText("$110,800")).toBeInTheDocument()
    expect(within(total).getByText("$290,550")).toBeInTheDocument()
    expect(within(total).getByText("$840 under budget")).toBeInTheDocument()
  })

  it("narrows to a vendor's lines on search, opening their groups", async () => {
    const { user } = await renderBudget()

    await user.type(
      screen.getByRole("textbox", { name: "Search lines, vendors and people" }),
      "Ledgerbridge"
    )

    const grid = screen.getByRole("table")
    expect(within(grid).getByText("Total, 3 lines")).toBeInTheDocument()
    expect(within(grid).getByText("Integration audit")).toBeInTheDocument()
    expect(within(grid).getByText("ERP connector")).toBeInTheDocument()
    expect(within(grid).getByText("Entitlement sync")).toBeInTheDocument()
    expect(within(grid).queryByText("Portal theme build")).toBeNull()
  })

  // jsdom computes no line height; the class is what keeps a field label
  // 12px tall, as reui.io draws the block (see FIELD_LABEL_LINE).
  it("opens Add Line as a form whose labels take one line", async () => {
    const { user } = await renderBudget()

    await user.click(screen.getByRole("button", { name: "Add Line" }))

    const sheet = await screen.findByRole("dialog")
    expect(
      within(sheet).getByRole("heading", { name: "Add Line" })
    ).toBeInTheDocument()
    expect(within(sheet).getByLabelText("Name")).toBeInTheDocument()
    expect(sheet.className).toContain(FIELD_LABEL_LINE)
  })

  it("opens a line in the sheet, with what moved it", async () => {
    const { user } = await renderBudget()

    await user.click(screen.getByRole("button", { name: "Plan catalog" }))

    const sheet = await screen.findByRole("dialog")
    expect(
      within(sheet).getByRole("heading", { name: "Plan catalog" })
    ).toBeInTheDocument()
    expect(within(sheet).getByText("In Progress")).toBeInTheDocument()
    expect(within(sheet).getAllByText(/\$4,800 over budget/).length).toBe(1)
  })
})

// A budget line is the page's record. The block ships its whole life cycle:
// these hold it in place, from the form's refusals to Undo.
describe("Line CRUD", () => {
  it("views a line from its row, with Edit and Delete in its menu", async () => {
    const { user } = await renderBudget()

    await user.click(screen.getByRole("button", { name: "Order history" }))

    const sheet = await screen.findByRole("dialog")
    expect(
      within(sheet).getByRole("heading", { name: "Order history" })
    ).toBeInTheDocument()
    expect(within(sheet).getByText("Not Started")).toBeInTheDocument()
    for (const tab of ["Overview", "Decision", "Activity"]) {
      expect(within(sheet).getByRole("tab", { name: tab })).toBeInTheDocument()
    }

    await user.click(
      within(sheet).getByRole("button", { name: "More actions" })
    )
    expect(
      await screen.findByRole("menuitem", { name: "Edit Line" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("menuitem", { name: "Delete Line" })
    ).toBeInTheDocument()
  })

  it("adds a line, refusing an empty form first", async () => {
    const { user } = await renderBudget()

    await user.click(screen.getByRole("button", { name: "Add Line" }))
    const sheet = await screen.findByRole("dialog")
    const name = within(sheet).getByLabelText("Name")
    const submit = within(sheet).getByRole("button", { name: "Add Line" })

    await user.click(submit)
    expect(within(sheet).getByText("Name the line.")).toBeInTheDocument()
    expect(
      within(sheet).getByText("Add hours, licenses or a fixed fee.")
    ).toBeInTheDocument()
    expect(name).toHaveAttribute("aria-invalid", "true")
    expect(name).toHaveFocus()
    expectRefused(name)
    // "Add a part" marks all three parts and the budget it is shown under.
    for (const part of ["Hours", "Licenses", "Fixed Fee"]) {
      expect(groupOf(within(sheet).getByLabelText(part))).toHaveAttribute(
        "aria-invalid",
        "true"
      )
    }
    expect(
      within(sheet)
        .getByText("Add hours, licenses or a fixed fee.")
        .closest('[data-slot="field"]')
    ).toHaveAttribute("data-invalid", "true")
    expect(tilesOf()[0]).toContain("现存量: 9,263 吨")

    await user.type(name, "Webhook retries")
    await user.type(within(sheet).getByLabelText("Hours"), "40")
    // Hours clears "add a part", and asks for its rate at once.
    expect(
      within(sheet).queryByText("Add hours, licenses or a fixed fee.")
    ).toBeNull()
    expect(
      within(sheet).getByText("Enter the hourly rate.")
    ).toBeInTheDocument()
    await user.type(within(sheet).getByLabelText("Rate"), "150")
    expect(within(sheet).queryByText("Enter the hourly rate.")).toBeNull()
    expect(within(sheet).queryByText("Name the line.")).toBeNull()
    expect(within(sheet).getByText("$6,000")).toBeInTheDocument()
    await user.click(submit)

    expect(await screen.findByText("Line added")).toBeInTheDocument()
    expect(
      screen.getByText("Webhook retries, $6,000 budget.")
    ).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

    // It lands in Build, the form's workstream, and the project counts it.
    const grid = screen.getByRole("table")
    expect(
      within(grid).getByRole("button", { name: "Webhook retries" })
    ).toBeInTheDocument()
    expect(within(grid).getByText("40 h \u00d7 $150")).toBeInTheDocument()
    const tiles = tilesOf()
    expect(tiles[0]).toContain("现存量: 9,263 吨")
    expect(tiles[1]).toContain("88 项")
  })

  it("edits a line from its view and returns to it", async () => {
    const { user } = await renderBudget()

    await user.click(screen.getByRole("button", { name: "Order history" }))
    const sheet = await screen.findByRole("dialog")
    await user.click(
      within(sheet).getByRole("button", { name: "More actions" })
    )
    await user.click(await screen.findByRole("menuitem", { name: "Edit Line" }))

    expect(
      await within(sheet).findByRole("heading", { name: "Edit Line" })
    ).toBeInTheDocument()
    const name = within(sheet).getByLabelText("Name")
    const hours = within(sheet).getByLabelText("Hours")
    expect(name).toHaveValue("Order history")
    expect(name).toHaveFocus()
    expect(hours).toHaveValue("64")

    await user.clear(hours)
    await user.type(hours, "80")
    await user.click(
      within(sheet).getByRole("button", { name: "Save Changes" })
    )

    expect(
      await within(sheet).findByRole("heading", { name: "Order history" })
    ).toBeInTheDocument()
    expect(await screen.findByText("Line saved")).toBeInTheDocument()
    expect(
      screen.getByText("Order history, $12,000 budget.")
    ).toBeInTheDocument()
    expect(rowsOf().find((row) => row.includes("Order history"))).toContain(
      "80 h \u00d7 $150"
    )
    expect(tilesOf()[1]).toContain("88 项")
  })

  it("deletes a line after a confirm, and Undo puts it back in place", async () => {
    const { user } = await renderBudget()

    await user.click(
      screen.getByRole("button", { name: "Actions for Order history" })
    )
    await user.click(
      await screen.findByRole("menuitem", { name: "Delete Line" })
    )
    const confirm = await screen.findByRole("alertdialog", {
      name: "Delete Line?",
    })
    expect(
      within(confirm).getByText(
        /Order history and its \$9,600 budget leave the project\./
      )
    ).toBeInTheDocument()
    await user.click(within(confirm).getByRole("button", { name: "Delete" }))

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Order history" })).toBeNull()
    )
    // Sonner keeps earlier tests' toasts alive, each with an Undo of its own.
    const deleted = (await screen.findByText("Line deleted")).closest(
      "[data-sonner-toast]"
    ) as HTMLElement
    expect(tilesOf()[1]).toContain("88 项")
    // The row that asked went with its line, so focus goes to Add Line and
    // not to the top of the page.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Add Line" })).toHaveFocus()
    )

    await user.click(within(deleted).getByRole("button", { name: "Undo" }))

    expect(
      await screen.findByRole("button", { name: "Order history" })
    ).toBeInTheDocument()
    expect(tilesOf()[1]).toContain("88 项")
    const rows = rowsOf()
    const at = rows.findIndex((row) => row.includes("Order history"))
    expect(rows[at - 1]).toContain("Catalog clean-up")
    expect(rows[at + 1]).toContain("Redirect map")
  })

  it("keeps the line when the confirm is declined", async () => {
    const { user } = await renderBudget()

    await user.click(
      screen.getByRole("button", { name: "Actions for Order history" })
    )
    await user.click(
      await screen.findByRole("menuitem", { name: "Delete Line" })
    )
    const confirm = await screen.findByRole("alertdialog")
    await user.click(within(confirm).getByRole("button", { name: "Keep" }))

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    expect(
      screen.getByRole("button", { name: "Order history" })
    ).toBeInTheDocument()
    expect(tilesOf()[1]).toContain("88 项")
  })
})

// Every form checks itself against its Zod schema before anything is saved,
// says why on the field it refuses, and focuses the first one.
describe("Form refusals", () => {
  it("refuses a long name, a missing owner and rate, in the form's order", async () => {
    const { user } = await renderBudget()
    await user.click(screen.getByRole("button", { name: "Add Line" }))
    const sheet = await screen.findByRole("dialog")
    const name = within(sheet).getByLabelText("Name")
    const submit = within(sheet).getByRole("button", { name: "Add Line" })

    await user.click(name)
    await user.paste("x".repeat(41))
    await user.click(within(sheet).getByRole("combobox", { name: "Vendor" }))
    await user.click(await screen.findByRole("option", { name: /In-house/ }))
    await user.type(within(sheet).getByLabelText("Hours"), "40")
    await user.click(submit)

    expect(
      within(sheet).getByText("Keep the name under 40 characters.")
    ).toBeInTheDocument()
    expect(
      within(sheet).getByText("Pick who does the work.")
    ).toBeInTheDocument()
    expect(
      within(sheet).getByText("Enter the hourly rate.")
    ).toBeInTheDocument()
    const owner = within(sheet).getByRole("combobox", { name: "Owner" })
    expectRefused(name)
    expectRefused(owner)
    expect(groupOf(within(sheet).getByLabelText("Rate"))).toHaveAttribute(
      "aria-invalid",
      "true"
    )
    expect(name).toHaveFocus()
    expect(tilesOf()[0]).toContain("现存量: 9,263 吨")

    // Each fix moves the focus on to the next field still refused.
    await user.clear(name)
    await user.type(name, "Payout retries")
    expect(
      within(sheet).queryByText("Keep the name under 40 characters.")
    ).toBeNull()
    await user.click(submit)
    expect(owner).toHaveFocus()

    await user.click(owner)
    await user.click(await screen.findByRole("option", { name: /Priya Shah/ }))
    expect(within(sheet).queryByText("Pick who does the work.")).toBeNull()
    await user.click(submit)
    expect(within(sheet).getByLabelText("Rate")).toHaveFocus()

    await user.type(within(sheet).getByLabelText("Rate"), "150")
    await user.click(submit)
    expect(
      await screen.findByText("Payout retries, $6,000 budget.")
    ).toBeInTheDocument()
  })

  it("refuses a figure past a part's bound instead of clamping it", async () => {
    const { user } = await renderBudget()
    await user.click(screen.getByRole("button", { name: "Add Line" }))
    const sheet = await screen.findByRole("dialog")
    const hours = within(sheet).getByLabelText("Hours")

    // The steppers keep their bound: plus stops at 9,999.
    await user.type(hours, "9999")
    await user.tab()
    expect(stepperOf(hours, "increment")).toBeDisabled()
    expect(stepperOf(hours, "decrement")).toBeEnabled()

    await user.type(within(sheet).getByLabelText("Name"), "Load testing")
    await user.clear(hours)
    await user.type(hours, "12000")
    await user.type(within(sheet).getByLabelText("Rate"), "150")
    await user.click(within(sheet).getByRole("button", { name: "Add Line" }))

    // Typed past the bound, the figure stays as typed and is refused.
    expect(hours).toHaveValue("12,000")
    expect(within(sheet).getByText("Enter 9,999 or fewer.")).toBeInTheDocument()
    expect(groupOf(hours)).toHaveAttribute("aria-invalid", "true")
    expect(hours.closest('[data-slot="field"]')).toHaveAttribute(
      "data-invalid",
      "true"
    )
    expect(hours).toHaveFocus()
    expect(screen.getByRole("dialog")).toBe(sheet)

    await user.clear(hours)
    await user.type(hours, "40")
    expect(within(sheet).queryByText("Enter 9,999 or fewer.")).toBeNull()
  })

  it("keeps a line's end on or after its start", () => {
    const result = lineSchema.safeParse({
      ...NEW_LINE,
      name: "Load testing",
      fixed: 900,
      start: "2026-12-01",
      end: "2026-11-30",
    })

    expect(result.success).toBe(false)
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ["end"],
        message: "End on or after the start.",
      }),
    ])
  })

  it("refuses a forecast past its bound or with a long reason, and applies it once fixed", async () => {
    const { user } = await renderBudget()
    await user.click(
      screen.getByRole("button", { name: /^Update forecast for Order history/ })
    )
    const popover = await screen.findByRole("dialog")
    const hours = within(popover).getByLabelText("Hours Left")
    const reason = within(popover).getByLabelText("Reason")
    const apply = within(popover).getByRole("button", { name: "Apply" })

    // The steppers keep their bounds: minus stops at 0.
    await user.clear(hours)
    await user.type(hours, "0")
    await user.tab()
    expect(stepperOf(hours, "decrement")).toBeDisabled()

    await user.clear(hours)
    await user.type(hours, "12000")
    await user.click(reason)
    await user.paste("x".repeat(81))
    await user.click(apply)

    expect(hours).toHaveValue("12,000")
    expect(
      within(popover).getByText("Enter 9,999 or fewer.")
    ).toBeInTheDocument()
    expect(
      within(popover).getByText("Keep the reason under 80 characters.")
    ).toBeInTheDocument()
    expect(groupOf(hours)).toHaveAttribute("aria-invalid", "true")
    expectRefused(reason)
    expect(hours).toHaveFocus()
    expect(
      screen.getByRole("button", {
        name: /^Update forecast for Order history, now \$9,600/,
        hidden: true,
      })
    ).toBeInTheDocument()

    await user.clear(hours)
    await user.type(hours, "80")
    await user.clear(reason)
    await user.type(reason, "Two more export formats")
    expect(within(popover).queryByText("Enter 9,999 or fewer.")).toBeNull()
    expect(
      within(popover).queryByText("Keep the reason under 80 characters.")
    ).toBeNull()
    await user.click(apply)

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(
      screen.getByRole("button", {
        name: /^Update forecast for Order history, now \$12,000/,
      })
    ).toBeInTheDocument()
  })

  it("refuses an Adjust that changes nothing, on what is left", async () => {
    const { user } = await renderBudget()
    await user.click(screen.getByRole("button", { name: "Order history" }))
    const sheet = await screen.findByRole("dialog")
    await user.click(within(sheet).getByRole("tab", { name: "Decision" }))
    const save = within(sheet).getByRole("button", { name: "Save Decision" })
    const hours = within(sheet).getByLabelText("Hours Left")

    await user.click(save)

    expect(
      within(sheet).getByText("Change what is left first.")
    ).toBeInTheDocument()
    expect(groupOf(hours)).toHaveAttribute("aria-invalid", "true")
    await waitFor(() => expect(hours).toHaveFocus())
    expect(screen.getByRole("dialog")).toBe(sheet)

    await user.clear(hours)
    await user.type(hours, "70")
    expect(within(sheet).queryByText("Change what is left first.")).toBeNull()
    expect(groupOf(hours)).not.toHaveAttribute("aria-invalid", "true")
    await user.click(save)

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(
      screen.getByRole("button", {
        name: /^Update forecast for Order history, now \$10,500/,
      })
    ).toBeInTheDocument()
  })

  it("asks a Hold for a short note to the vendor before saving it", async () => {
    const { user } = await renderBudget()
    await user.click(screen.getByRole("button", { name: "Plan catalog" }))
    const sheet = await screen.findByRole("dialog")
    await user.click(within(sheet).getByRole("tab", { name: "Decision" }))
    await user.click(within(sheet).getByRole("button", { name: "Hold" }))
    const note = within(sheet).getByLabelText(/^Note to/)
    const save = within(sheet).getByRole("button", { name: "Save Decision" })

    await user.click(save)
    expect(
      within(sheet).getByText("Say why, it goes in the change log.")
    ).toBeInTheDocument()
    expectRefused(note)
    expect(note).toHaveFocus()
    expect(screen.getByRole("dialog")).toBe(sheet)

    // Adjust needs no note: switching to it drops the refusal, and back
    // to Hold brings it again.
    await user.click(within(sheet).getByRole("button", { name: "Adjust" }))
    expect(
      within(sheet).queryByText("Say why, it goes in the change log.")
    ).toBeNull()
    await user.click(within(sheet).getByRole("button", { name: "Hold" }))
    expect(
      within(sheet).getByText("Say why, it goes in the change log.")
    ).toBeInTheDocument()

    await user.click(note)
    await user.paste("x".repeat(241))
    expect(
      within(sheet).getByText("Keep the note under 240 characters.")
    ).toBeInTheDocument()
    await user.click(save)
    expect(note).toHaveFocus()
    expect(screen.getByRole("dialog")).toBe(sheet)

    await user.clear(note)
    await user.type(note, "Fit the remaining work in the plan.")
    expect(
      within(sheet).queryByText("Keep the note under 240 characters.")
    ).toBeNull()
    await user.click(save)

    expect(await screen.findByText("Held to plan")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("refuses a Cover the contingency cannot hold", () => {
    const schema = decisionSchemaFor({
      shortfall: 4800,
      reserve: 3000,
      current: { hours: 0, qty: 0, fixed: 0 },
    })
    const result = schema.safeParse({
      decision: "move",
      left: { hours: 0, qty: 0, fixed: 0 },
      note: "Covered from contingency",
    })

    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ["decision"],
        message: "Contingency has $3,000 left, short of $4,800.",
      }),
    ])
  })
})

// From md the budget fits the height the shell leaves and its rows scroll
// inside, as the P&L does. jsdom lays nothing out, so this holds the chain the
// fit rests on: the frame is capped, and every box from it down to the scroll
// viewport may shrink below its content. One box without min-h-0 and the
// frame runs off the screen again.
// 2026-11-17, the developer's request ("сделай также и для страницы Budgets
// как делали на странице Controls ... standard font family и standard font
// size как на странице Dashboard"): Inter throughout, at 12, 14 and the
// Dashboard's 24px for figures. The sheet and the forms render on demand,
// so their source is read too.
describe("ProjectBudget type", () => {
  // Sizes the page does not use: the block's 16 and 18px, and anything set
  // by hand in pixels.
  const OFF_SCALE =
    '[class*="font-mono"], [class*="text-base"], [class*="text-lg"], [class*="text-xl"], [class*="text-3xl"], [class*="text-[1"], [class*="text-[9"]'

  it("sets the page in Inter at standard sizes", async () => {
    await renderBudget()

    const frame = document.querySelector<HTMLElement>('[data-slot="frame"]')!
    expect(frame.querySelectorAll(OFF_SCALE)).toHaveLength(0)

    // The tiles' figures at the Dashboard's KPI size, 24px, tight.
    const tiles = within(
      screen.getByRole("region", { name: "库存健康度" })
    ).getAllByRole("article")
    for (const tile of tiles) {
      expect(tile.querySelector(".text-2xl.tracking-tight")).not.toBeNull()
    }

    // Column names as every other grid draws them: 12px, regular.
    expect(document.querySelector("thead tr")!.className).toContain(HEADER_ROW)
  })

  it("sets the line sheet and the form at standard sizes", async () => {
    const { user } = await renderBudget()

    await user.click(screen.getByRole("button", { name: "Plan catalog" }))
    const sheet = await screen.findByRole("dialog")
    const title = sheet.querySelector<HTMLElement>("[data-slot=sheet-title]")!
    // The sheet's own 14px, as the Dashboard's sheets.
    expect(title.className).not.toMatch(/text-(lg|base)/)
    expect(sheet.querySelectorAll(OFF_SCALE)).toHaveLength(0)
  })

  // 2026-11-17, the sheets pass across the app: the forecast's range
  // toggle was the small size, 10px on 24px; it is the default, 12px.
  it("sets the forecast's range toggle at the toggle's own size", async () => {
    const { user } = await renderBudget()

    await user.click(screen.getByRole("button", { name: "Portal theme build" }))
    const sheet = await screen.findByRole("dialog")
    const range = within(sheet).getByRole("group", { name: "Chart range" })
    expect(range).not.toHaveAttribute("data-size", "sm")
  })

  it("sets a number field's figure at the Input's size", async () => {
    const { user } = await renderBudget()

    await user.click(screen.getByRole("button", { name: "Add Line" }))
    const sheet = await screen.findByRole("dialog")
    const hours = within(sheet).getByLabelText("Hours")
    expect(NUMBER_TEXT).toContain("md:text-xs/relaxed")
    for (const name of NUMBER_TEXT.split(" ")) {
      expect(hours.className.split(" ")).toContain(name)
    }
  })

  it("brings no off-scale size back in any source file", () => {
    const dir = "features/budgets/components"
    for (const file of readdirSync(dir).filter(
      (name) => name.endsWith(".tsx") && !name.endsWith(".test.tsx")
    )) {
      const source = readFileSync(`${dir}/${file}`, "utf8")
      expect(source, file).not.toMatch(
        /(?<!-)\bfont-mono\b|\btext-(base|lg|xl|3xl)\b|text-\[\d+px\]/
      )
    }
  })
})

// 2026-11-17, the developer's request ("на странице Budgets сделай
// icon-tile", over crops of the grid's row glyphs): the rows' tiles are the
// Dashboard's raised one, as Controls' are; the health tiles keep their
// tinted soft tile.
describe("ProjectBudget icon tiles", () => {
  it("raises every row's glyph tile, in the grid and the sheet", async () => {
    const { user } = await renderBudget()

    const grid = screen.getByRole("table")
    const rowTiles = grid.querySelectorAll<HTMLElement>("[data-slot=icon-tile]")
    expect(rowTiles.length).toBeGreaterThan(10)
    for (const tile of rowTiles) {
      expect(tile.dataset.variant).toBe("elevated")
      expect(tile.dataset.size).toBe("xs")
    }
    const health = screen.getByRole("region", { name: "库存健康度" })
    for (const tile of health.querySelectorAll<HTMLElement>(
      "[data-slot=icon-tile]"
    )) {
      expect(tile.dataset.variant).toBe("soft")
    }

    await user.click(screen.getByRole("button", { name: "Plan catalog" }))
    const sheet = await screen.findByRole("dialog")
    const sheetTiles = sheet.querySelectorAll<HTMLElement>(
      "[data-slot=icon-tile]"
    )
    expect(sheetTiles.length).toBeGreaterThan(0)
    for (const tile of sheetTiles) {
      expect(tile.dataset.variant).toBe("elevated")
    }
  })
})

describe("ProjectBudget height", () => {
  it("caps the frame and lets every box down to the viewport shrink", async () => {
    await renderBudget()

    const viewport = document.querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]'
    )!
    const scrollArea = viewport.closest<HTMLElement>(
      '[data-slot="data-grid-scroll-area"]'
    )!
    const grid = scrollArea.parentElement!.parentElement!
    const panel = grid.closest<HTMLElement>('[data-slot="frame-panel"]')!
    const frame = panel.closest<HTMLElement>('[data-slot="frame"]')!

    expect(frame).toHaveClass("md:max-h-full")
    for (const box of [panel, grid, scrollArea]) {
      expect(box).toHaveClass("md:flex", "md:min-h-0", "md:flex-col")
    }
    // The scroll area's own wrapper takes no class, so the grid sets its.
    expect(grid).toHaveClass("md:*:flex", "md:*:min-h-0", "md:*:flex-col")
    // Below md the viewport keeps the block's height; from md it has none.
    expect(scrollArea).toHaveClass(
      "[&_[data-slot=scroll-area-viewport]]:max-h-129",
      "md:[&_[data-slot=scroll-area-viewport]]:max-h-none"
    )
    // The tiles scroll sideways as a swipe row, so they must not give first.
    expect(screen.getByRole("region", { name: "库存健康度" })).toHaveClass(
      "shrink-0"
    )
  })
})

// The search and the controls after it sit at the bar's right edge by their
// own width, so on a slow device the search stepped left as they arrived.
describe("ProjectBudget toolbar", () => {
  it("holds the bar until its last control has arrived", async () => {
    await renderBudget()

    const bar = screen.getByRole("group", { name: "Row density" })
      .parentElement as HTMLElement
    expect(bar.className).toContain(
      "[&:not(:has(>[data-toolbar-end]))]:invisible"
    )
    expect(bar.lastElementChild).toHaveAttribute("data-toolbar-end")
    expect(bar.lastElementChild).toHaveAttribute("hidden")
  })
})

describe("ProjectBudget first paint", () => {
  // The server cannot know the viewport, so it holds the grid area with a
  // plain placeholder instead of drawing the desktop table a phone would
  // flash before hydration.
  it("holds the grid on the server and paints the grid only once mounted", async () => {
    const html = renderToString(<ProjectBudget />)

    expect(html).toContain('aria-hidden="true" class="min-h-96"')
    expect(html).not.toContain('data-prefill=""')
    expect(html).not.toContain('data-slot="data-grid-table"')
    // The KPI tiles and toolbar are still in the first frame.
    expect(html).toContain("现存量")

    await renderBudget()

    expect(document.querySelector("[data-prefill]")).toBeNull()
    expect(
      document.querySelector('[data-slot="data-grid-table"]')
    ).not.toBeNull()
  })
})
