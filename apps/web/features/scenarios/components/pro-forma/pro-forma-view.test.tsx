import { readdirSync, readFileSync } from "node:fs"

import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { Toaster } from "sonner"
import { describe, expect, it } from "vitest"

import { PLANS } from "@/features/dashboard/components/data"
import { LINES, REPORT_YEAR } from "@/features/pnl/components/data"

import { DEFAULT_HORIZON, DEFAULT_INPUTS, FIRST_YEAR } from "./data"
import { ProFormaView } from "./pro-forma-view"

// The grid's scroll area settles in an effect after mount; the async act lets
// it, so no state update lands outside a test's await.
async function renderProForma() {
  await act(async () => {
    render(<ProFormaView />)
  })
}

describe("Pro forma data", () => {
  // Year 1 is the year after the P&L's, and the hint under the grid says so.
  it("names its first year as the year after the P&L's", () => {
    expect(FIRST_YEAR).toBe(REPORT_YEAR + 1)
  })

  // A line Margin already sells or pays for keeps Margin's name for it.
  it("names its lines as the catalog and the P&L do", () => {
    const known = new Set([
      ...PLANS.map((plan) => plan.product),
      ...LINES.map((line) => line.label),
    ])
    // The two lines only an acquired book has.
    const own = new Set(["Account Mgmt", "Reserves"])
    const labels = [...DEFAULT_INPUTS.incomes, ...DEFAULT_INPUTS.expenses].map(
      (line) => line.label
    )

    for (const label of labels) {
      expect(known.has(label) || own.has(label), label).toBe(true)
    }
    expect(labels.filter((label) => own.has(label))).toHaveLength(own.size)
  })
})

describe("ProFormaView", () => {
  // The tools sit at the header's right edge by their own width, so on a
  // slow device the horizon select stepped left as the rest arrived. They
  // show once the marker that ends them is in the document.
  it("holds the header's tools until the last has arrived", async () => {
    await renderProForma()

    const tools = screen.getByRole("button", { name: "New Line" })
      .parentElement as HTMLElement
    expect(tools.className).toContain(
      "[&:not(:has(>[data-tools-end]))]:invisible"
    )
    expect(tools.lastElementChild).toHaveAttribute("data-tools-end")
    expect(tools.lastElementChild).toHaveAttribute("hidden")
  })

  it("names the scenario and sums up its first year", async () => {
    await renderProForma()

    expect(screen.getByText("Acquisition Pro Forma")).toBeInTheDocument()
    expect(screen.getByText("EBITDA 67,160")).toBeInTheDocument()
    expect(screen.getByText("Cash Flow 20,279")).toBeInTheDocument()
    expect(screen.getByText("Total ROI 37.2%")).toBeInTheDocument()
    // Which calendar year the first column is.
    expect(
      screen.getByText(`Year 1 is FY ${FIRST_YEAR}. Click a year to focus it.`)
    ).toBeInTheDocument()
  })

  it("lists the book's revenue and cost lines, in a grid", async () => {
    await renderProForma()

    const grid = screen.getByRole("grid")
    const lines = [
      "Subscriptions",
      "Churn",
      "Net Subscriptions",
      ...DEFAULT_INPUTS.incomes.map((line) => line.label),
      ...DEFAULT_INPUTS.expenses.map((line) => line.label),
      "EBITDA",
      "Debt Service",
    ]
    for (const label of lines) {
      expect(within(grid).getAllByText(label).length).toBeGreaterThan(0)
    }
  })

  it("heads a column for each year of the horizon", async () => {
    await renderProForma()

    for (let year = 1; year <= DEFAULT_HORIZON; year += 1) {
      expect(
        screen.getByRole("button", { name: `Focus Year ${year}` })
      ).toBeInTheDocument()
    }
    expect(
      screen.queryByRole("button", {
        name: `Focus Year ${DEFAULT_HORIZON + 1}`,
      })
    ).not.toBeInTheDocument()
  })

  it("reads the loan off the deal and reprices it when the price moves", async () => {
    const user = userEvent.setup()
    await renderProForma()

    // 70% of $460,000 borrowed; 30% down plus closing costs paid in cash.
    expect(screen.getByText("$322K")).toBeInTheDocument()
    expect(screen.getByText("$150.5K")).toBeInTheDocument()

    const price = screen.getByRole("textbox", { name: "Purchase price" })
    await user.clear(price)
    // A deal field selects its value a frame after focus. Typing waits for
    // that frame: landing between two keystrokes, the selection would have
    // the second replace the first.
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve))
    })
    await user.type(price, "500000{Enter}")

    expect(screen.getByText("$350K")).toBeInTheDocument()
    expect(screen.getByText("$162.5K")).toBeInTheDocument()
  })
})

describe("ProFormaView first paint", () => {
  // The server cannot measure, so its HTML carries the mark PREFILL's CSS
  // keys on; the mounted grid has measured and drops it.
  it("marks the grid on the server and not once mounted", async () => {
    expect(renderToString(<ProFormaView />)).toContain('data-prefill=""')

    await renderProForma()

    expect(document.querySelector("[data-prefill]")).toBeNull()
  })

  // The pinned Total ROI wait for the legend to arrive, so the panel that holds
  // them back must be the legend's own parent, and the legend must be named.
  it("holds the totals for a legend that is the panel's own child", () => {
    const page = document.createElement("div")
    page.innerHTML = renderToString(<ProFormaView />)

    const legend = page.querySelector("[data-slot=grid-legend]")
    const panel = legend?.parentElement
    expect(legend).not.toBeNull()
    expect(panel?.className).toContain(
      "[&:not(:has(>[data-slot=grid-legend]))_[data-prefill]_tfoot]:invisible"
    )
    expect(panel?.querySelector("[data-prefill] tfoot")).not.toBeNull()
  })
})

// The toasts carry Undo, so the tests mount Sonner's Toaster beside the grid.
async function renderWithToasts() {
  const user = userEvent.setup()
  await act(async () => {
    render(
      <>
        <ProFormaView />
        <Toaster />
      </>
    )
  })
  return { user }
}

type User = ReturnType<typeof userEvent.setup>

/** Opens a row's menu and picks one of its items. */
async function pickRowAction(user: User, line: string, item: string) {
  await user.click(screen.getByRole("button", { name: `Actions for ${line}` }))
  await user.click(await screen.findByRole("menuitem", { name: item }))
}

/** A line's view, opened from its row menu. */
async function viewLine(user: User, line: string) {
  await pickRowAction(user, line, "View Line")
  return screen.findByRole("dialog", { name: line })
}

/** A year's row in the view's By Year table. */
function yearRow(sheet: HTMLElement, year: number) {
  const header = within(
    within(sheet).getByRole("table", { name: "By year" })
  ).getByRole("rowheader", {
    name: `Year ${year}, FY ${FIRST_YEAR + year - 1}`,
  })
  return header.parentElement as HTMLElement
}

/** The grid's line labels: read from the DOM, since an open sheet hides the page. */
const gridLabels = () =>
  Array.from(
    document.querySelectorAll<HTMLElement>(
      '[role="grid"] td[data-col-id="label"]'
    ),
    (cell) => cell.textContent
  )

/**
 * Undo on the toast with this title. Sonner's toasts outlive a test, so an
 * earlier test's Undo can still be on screen.
 */
async function undo(user: User, title: string) {
  const toast = (await screen.findByText(title)).closest<HTMLElement>(
    "[data-sonner-toast]"
  )
  if (!toast) throw new Error(`No toast titled ${title}`)
  await user.click(within(toast).getByRole("button", { name: "Undo" }))
}

async function retype(user: User, field: HTMLElement, text: string) {
  await user.clear(field)
  await user.type(field, text)
}

describe("ProFormaView lines: view, edit, add", () => {
  it("views a line: its facts, every year and its share of the section", async () => {
    const { user } = await renderWithToasts()
    const sheet = await viewLine(user, "Advisory Retainer")

    expect(
      within(sheet).getByText(
        "In the Revenues section; counts toward Net Revenue."
      )
    ).toBeVisible()
    // $1,250 a month, as the grid's Monthly column has it.
    expect(within(sheet).getByText("Monthly Amount")).toBeVisible()
    expect(within(sheet).getByText("1,250")).toBeVisible()
    expect(within(sheet).getByText("Input")).toBeVisible()

    // Twelve months of it, 8.0% of the year's $186,984 net revenue.
    const first = yearRow(sheet, 1)
    expect(within(first).getByText("15,000")).toBeVisible()
    expect(within(first).getByText("8.0%")).toBeVisible()
    expect(
      within(
        within(sheet).getByRole("table", { name: "By year" })
      ).getAllByRole("rowheader")
    ).toHaveLength(DEFAULT_HORIZON)

    // It opens on Close, so Enter on open neither edits nor removes.
    expect(within(sheet).getByRole("button", { name: "Close" })).toHaveFocus()
    expect(
      within(sheet).getByRole("button", { name: "Edit Line" })
    ).toBeVisible()
    expect(
      within(sheet).getByRole("button", { name: "Remove Line" })
    ).toBeVisible()
  })

  it("views a calculated line with nothing to edit or remove", async () => {
    const { user } = await renderWithToasts()
    const sheet = await viewLine(user, "Debt Service")

    expect(within(sheet).getByText("In the Cash Flow section.")).toBeVisible()
    expect(within(sheet).getByText("Calculated")).toBeVisible()
    expect(within(sheet).getByText("10 yr Loan")).toBeVisible()
    expect(
      within(sheet).queryByRole("button", { name: "Edit Line" })
    ).not.toBeInTheDocument()
    expect(
      within(sheet).queryByRole("button", { name: "Remove Line" })
    ).not.toBeInTheDocument()
  })

  it("edits a line from its view and returns to it", async () => {
    const { user } = await renderWithToasts()
    const sheet = await viewLine(user, "Advisory Retainer")

    await user.click(within(sheet).getByRole("button", { name: "Edit Line" }))
    const name = within(sheet).getByLabelText("Name")
    const amount = within(sheet).getByLabelText("Monthly Amount")
    expect(name).toHaveFocus()
    expect(name).toHaveValue("Advisory Retainer")
    expect(amount).toHaveValue("1250")

    await retype(user, amount, "2000")
    await user.click(within(sheet).getByRole("button", { name: "Save Line" }))

    // Back on the view with the new figures, focus on Edit Line.
    expect(await within(sheet).findByText("2,000")).toBeVisible()
    expect(within(yearRow(sheet, 1)).getByText("24,000")).toBeVisible()
    expect(
      within(sheet).getByRole("button", { name: "Edit Line" })
    ).toHaveFocus()
    expect(await screen.findByText("Line saved")).toBeInTheDocument()
  })

  it("goes back to the view when an edit from it is cancelled", async () => {
    const { user } = await renderWithToasts()
    const sheet = await viewLine(user, "Onboarding Pack")

    await user.click(within(sheet).getByRole("button", { name: "Edit Line" }))
    await retype(user, within(sheet).getByLabelText("Name"), "Setup Fee")
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }))

    expect(
      await within(sheet).findByRole("button", { name: "Edit Line" })
    ).toHaveFocus()
    expect(gridLabels()).toContain("Onboarding Pack")
    expect(gridLabels()).not.toContain("Setup Fee")
  })

  it("removes a line from its view after a confirm, and Undo puts it back", async () => {
    const { user } = await renderWithToasts()
    const sheet = await viewLine(user, "Onboarding Pack")

    await user.click(within(sheet).getByRole("button", { name: "Remove Line" }))
    const confirm = await screen.findByRole("alertdialog", {
      name: "Remove Line?",
    })
    expect(within(confirm).getByText("Onboarding Pack")).toBeVisible()
    await user.click(
      within(confirm).getByRole("button", { name: "Remove Line" })
    )

    expect(gridLabels()).not.toContain("Onboarding Pack")
    await undo(user, "Line removed")
    expect(gridLabels()).toContain("Onboarding Pack")
  })

  it("adds a line from New Line, refusing an empty form first", async () => {
    const { user } = await renderWithToasts()

    await user.click(screen.getByRole("button", { name: "New Line" }))
    const sheet = await screen.findByRole("dialog", { name: "New Line" })
    const name = within(sheet).getByLabelText("Name")
    const add = within(sheet).getByRole("button", { name: "Add Line" })

    // It opens on the grid's first section that takes lines.
    expect(name).toHaveFocus()
    expect(within(sheet).getByLabelText("Section")).toHaveTextContent(
      "Revenues"
    )
    expect(within(sheet).getByText("Counts toward Net Revenue.")).toBeVisible()

    await user.click(add)
    expect(within(sheet).getByText("Name the line.")).toBeVisible()
    expect(within(sheet).getByText("Enter a positive number.")).toBeVisible()
    expect(name).toHaveFocus()

    // Another section brings its total and its own basis.
    await user.click(within(sheet).getByLabelText("Section"))
    await user.click(await screen.findByRole("option", { name: "Expenses" }))
    expect(
      within(sheet).getByText("Counts toward Total Expenses.")
    ).toBeVisible()
    expect(within(sheet).getByLabelText("Basis")).toHaveTextContent("Annual")

    await user.type(name, "Compliance")
    await user.type(within(sheet).getByLabelText("Annual Amount"), "2400")
    await user.click(add)

    // The sheet closes on the new line, last in Expenses.
    expect(await screen.findByText("Line added")).toBeInTheDocument()
    const labels = gridLabels()
    expect(labels.indexOf("Compliance")).toBe(labels.indexOf("Reserves") + 1)

    await undo(user, "Line added")
    expect(gridLabels()).not.toContain("Compliance")
  })

  it("returns focus to New Line when its form is cancelled", async () => {
    const { user } = await renderWithToasts()
    const newLine = screen.getByRole("button", { name: "New Line" })

    await user.click(newLine)
    const sheet = await screen.findByRole("dialog", { name: "New Line" })
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }))

    await waitFor(() => expect(newLine).toHaveFocus())
  })

  // The block's own Add Line, from a section's menu: its section is fixed.
  it("keeps the section's Add Line form without a section to pick", async () => {
    const { user } = await renderWithToasts()

    await pickRowAction(user, "Total Expenses", "Add Line")
    const sheet = await screen.findByRole("dialog", {
      name: "Add Expense Line",
    })

    expect(within(sheet).queryByLabelText("Section")).not.toBeInTheDocument()
    expect(within(sheet).getByLabelText("Basis")).toHaveTextContent("Annual")
  })
})

/** A control's Field, the wrapper that turns red with it. */
const fieldOf = (control: HTMLElement) =>
  control.closest<HTMLElement>("[data-slot=field]")!

/** Refused: the control says so, and its Field does. */
function expectRefused(control: HTMLElement) {
  expect(control).toHaveAttribute("aria-invalid", "true")
  expect(fieldOf(control)).toHaveAttribute("data-invalid", "true")
}

function expectAccepted(control: HTMLElement) {
  expect(control).not.toHaveAttribute("aria-invalid", "true")
  expect(fieldOf(control)).not.toHaveAttribute("data-invalid", "true")
}

/** The text an input points at with aria-describedby. */
const descriptionOf = (control: HTMLElement) =>
  document.getElementById(control.getAttribute("aria-describedby") ?? "")
    ?.textContent

describe("ProFormaView line form: validation", () => {
  it("refuses an empty new line on each field, and adds nothing", async () => {
    const { user } = await renderWithToasts()
    const before = gridLabels()
    await user.click(screen.getByRole("button", { name: "New Line" }))
    const sheet = await screen.findByRole("dialog", { name: "New Line" })
    const name = within(sheet).getByLabelText("Name")
    const amount = within(sheet).getByLabelText("Monthly Amount")

    await user.click(within(sheet).getByRole("button", { name: "Add Line" }))

    expect(within(sheet).getByText("Name the line.")).toBeVisible()
    expect(within(sheet).getByText("Enter a positive number.")).toBeVisible()
    expectRefused(name)
    expectRefused(amount)
    expect(name).toHaveFocus()
    expect(gridLabels()).toEqual(before)

    // Each message clears as its field is fixed.
    await user.type(name, "Royalties")
    expect(within(sheet).queryByText("Name the line.")).not.toBeInTheDocument()
    expectAccepted(name)
    await user.type(amount, "300")
    expect(
      within(sheet).queryByText("Enter a positive number.")
    ).not.toBeInTheDocument()
    expectAccepted(amount)
    // The hint is back where the message was.
    expect(within(sheet).getByText("Times twelve for year one.")).toBeVisible()
  })

  it("refuses a name over 60 characters", async () => {
    const { user } = await renderWithToasts()
    await user.click(screen.getByRole("button", { name: "New Line" }))
    const sheet = await screen.findByRole("dialog", { name: "New Line" })
    const name = within(sheet).getByLabelText("Name")
    await user.type(name, "x".repeat(61))
    await user.type(within(sheet).getByLabelText("Monthly Amount"), "300")

    await user.click(within(sheet).getByRole("button", { name: "Add Line" }))

    expect(
      within(sheet).getByText("Keep the name under 60 characters.")
    ).toBeVisible()
    expectRefused(name)
    expect(name).toHaveFocus()
    expect(gridLabels()).not.toContain("x".repeat(61))
  })

  // Cash lines are signed: a section change checks the amount again.
  it("checks the amount by the section picked", async () => {
    const { user } = await renderWithToasts()
    await user.click(screen.getByRole("button", { name: "New Line" }))
    const sheet = await screen.findByRole("dialog", { name: "New Line" })
    await user.type(within(sheet).getByLabelText("Name"), "Earn-out")
    const amount = within(sheet).getByLabelText("Monthly Amount")
    await user.type(amount, "-500")

    await user.click(within(sheet).getByRole("button", { name: "Add Line" }))
    expect(within(sheet).getByText("Enter a positive number.")).toBeVisible()
    expect(amount).toHaveFocus()

    await user.click(within(sheet).getByLabelText("Section"))
    await user.click(await screen.findByRole("option", { name: "Cash Flow" }))
    await waitFor(() =>
      expect(
        within(sheet).queryByText("Enter a positive number.")
      ).not.toBeInTheDocument()
    )
    expectAccepted(within(sheet).getByLabelText("Monthly Amount"))

    await retype(user, within(sheet).getByLabelText("Monthly Amount"), "abc")
    expect(within(sheet).getByText("Enter a number.")).toBeVisible()
  })

  it("keeps a growth rate at 25% or less, and the line as it was", async () => {
    const { user } = await renderWithToasts()
    await pickRowAction(user, "Revenue Growth", "Edit Line")
    const sheet = await screen.findByRole("dialog", { name: "Edit Line" })
    const rate = within(sheet).getByLabelText("Yearly Rate")
    await retype(user, rate, "30")

    await user.click(within(sheet).getByRole("button", { name: "Save Line" }))

    expect(within(sheet).getByText("Keep growth at 25% or less.")).toBeVisible()
    expectRefused(rate)
    expect(rate).toHaveFocus()
    // Still the form; the grid still reads 4.0%.
    expect(
      within(sheet).getByRole("heading", { name: "Edit Line" })
    ).toBeVisible()
    expect(
      document.querySelector('tr[data-row-id="growth-revenue"]')
    ).toHaveTextContent("4.0%")

    await retype(user, rate, "5")
    expectAccepted(rate)
    await user.click(within(sheet).getByRole("button", { name: "Save Line" }))
    expect(
      await screen.findByText("Revenue Growth feeds every year.")
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(
        document.querySelector('tr[data-row-id="growth-revenue"]')
      ).toHaveTextContent("5.0%")
    )
  })

  it("keeps a share of subscriptions at 100% or less", async () => {
    const { user } = await renderWithToasts()
    await pickRowAction(user, "Cloud Hosting", "Edit Line")
    const sheet = await screen.findByRole("dialog", { name: "Edit Line" })
    const share = within(sheet).getByLabelText("Share of Subscriptions")
    await retype(user, share, "150")

    await user.click(within(sheet).getByRole("button", { name: "Save Line" }))

    expect(within(sheet).getByText("Keep it at 100% or less.")).toBeVisible()
    expectRefused(share)
  })
})

/** Waits the frame a deal field takes to select its text after focus. */
async function settleSelection() {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(resolve))
  })
}

describe("ProFormaView deal toolbar: validation", () => {
  // A refused value stays typed and focused; the field says why in a
  // tooltip, and the deal keeps its price.
  it("refuses a price that is not a number, then takes one", async () => {
    const user = userEvent.setup()
    await renderProForma()
    const price = screen.getByRole("textbox", { name: "Purchase price" })

    await user.clear(price)
    await settleSelection()
    await user.type(price, "abc{Enter}")

    expect(price).toHaveFocus()
    expect(price).toHaveValue("abc")
    expect(price).toHaveAttribute("aria-invalid", "true")
    expect(await screen.findByText("Enter a positive number.")).toBeVisible()
    expect(descriptionOf(price)).toBe("Enter a positive number.")
    expect(screen.getByText("$322K")).toBeInTheDocument()

    // Fixing it clears the message; Enter commits it.
    await user.clear(price)
    await user.type(price, "500000")
    expect(price).not.toHaveAttribute("aria-invalid", "true")
    await user.keyboard("{Enter}")
    expect(screen.getByText("$350K")).toBeInTheDocument()
  })

  it("keeps the down payment at 100% and the term at 1 to 40 years", async () => {
    const user = userEvent.setup()
    await renderProForma()
    const down = screen.getByRole("textbox", { name: "Down payment percent" })
    const term = screen.getByRole("textbox", { name: "Loan term in years" })

    await user.clear(down)
    await settleSelection()
    await user.type(down, "150{Enter}")
    expect(down).toHaveAttribute("aria-invalid", "true")
    expect(await screen.findByText("Keep it at 100% or less.")).toBeVisible()

    // Escape drops it: the deal's 30% is back.
    await user.keyboard("{Escape}")
    expect(down).toHaveValue("30")
    expect(down).not.toHaveAttribute("aria-invalid", "true")

    await user.clear(term)
    await settleSelection()
    await user.type(term, "0")
    // A blur commits too: a refused value stays, marked, for later.
    await user.tab()
    expect(term).toHaveValue("0")
    expect(term).toHaveAttribute("aria-invalid", "true")
    expect(descriptionOf(term)).toBe("Keep the term between 1 and 40 years.")
    expect(screen.getByText("$322K")).toBeInTheDocument()
  })
})

describe("ProFormaView grid cells: validation", () => {
  // A refused cell reopens its editor on the next animation frame; under a
  // loaded CI run that frame can land past waitFor's own 1s limit.
  const REOPEN_WAIT = 3_000
  /** The grid's own editor, open on a cell. */
  const editor = (name: string) =>
    screen.findByRole("textbox", { name }, { timeout: REOPEN_WAIT })

  // A line's name is typed in its cell. A refused one reopens the editor on
  // what was typed, marked invalid, with the reason in a tooltip.
  it("refuses a blank name in the cell, and keeps the editor open", async () => {
    const { user } = await renderWithToasts()
    await user.click(
      screen.getByRole("button", { name: "Add line to Revenues" })
    )
    let name = await editor("Line Item")
    expect(name).toHaveValue("New Income")

    await user.clear(name)
    await user.keyboard("{Enter}")

    // A plain query inside waitFor: an async find nested in it fights over
    // React's act environment, and under load outlasts waitFor's own limit.
    await waitFor(
      () => {
        name = screen.getByRole("textbox", { name: "Line Item" })
        expect(name).toHaveAttribute("aria-invalid", "true")
      },
      { timeout: REOPEN_WAIT }
    )
    expect(name).toHaveValue("")
    expect(name).toHaveFocus()
    expect(await screen.findByText("Name the line.")).toBeVisible()
    expect(descriptionOf(name)).toBe("Name the line.")
    expect(gridLabels()).toContain("New Income")

    // Typing a name clears it; Enter renames the line.
    await user.type(name, "Royalties")
    expect(name).not.toHaveAttribute("aria-invalid")
    expect(screen.queryByText("Name the line.")).not.toBeInTheDocument()
    await user.keyboard("{Enter}")
    await waitFor(() => expect(gridLabels()).toContain("Royalties"))
    expect(gridLabels()).not.toContain("New Income")
  })

  it("refuses a negative monthly amount, and Escape keeps the figure", async () => {
    const { user } = await renderWithToasts()
    const cell = screen
      .getAllByText("Advisory Retainer")[0]
      .closest("tr")!
      .querySelector<HTMLElement>('td[data-col-id="monthly"]')!
    // One press on an input's cell opens its editor.
    await user.click(cell)
    let amount = await editor("Monthly")

    await user.clear(amount)
    await user.type(amount, "-5{Enter}")

    await waitFor(
      () => {
        amount = screen.getByRole("textbox", { name: "Monthly" })
        expect(amount).toHaveAttribute("aria-invalid", "true")
      },
      { timeout: REOPEN_WAIT }
    )
    expect(amount).toHaveValue("-5")
    expect(await screen.findByText("Enter a positive number.")).toBeVisible()
    expect(descriptionOf(amount)).toBe("Enter a positive number.")

    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: "Monthly" })).toBeNull()
    )
    expect(screen.queryByText("Enter a positive number.")).toBeNull()
    expect(cell).toHaveTextContent("1,250")
  })
})

// 2026-11-17, the developer's request ("сделай также и для страницы
// Scenarios как делали на странице Controls"): every text in Inter at the
// Dashboard's sizes, 12, 14 and 24px, as Controls, Transactions, Cash Flow,
// Receivables and Budgets were set the same day.
describe("ProFormaView type", () => {
  // Sizes the page does not use: monospace, the block's 18px titles and
  // anything set by hand in pixels. Not `text-[` alone: the input group
  // carries a 10px rule for a kbd the toolbar never shows.
  const OFF_SCALE =
    '[class*="font-mono"], [class*="text-base"], [class*="text-lg"], [class*="text-xl"], [class*="text-[1"], [class*="text-[9"]'

  it("sets the grid in Inter at standard sizes, its column names regular", async () => {
    await renderProForma()

    const frame = document.querySelector<HTMLElement>('[data-slot="frame"]')!
    expect(frame.querySelectorAll(OFF_SCALE)).toHaveLength(0)

    // Column names as every other grid in Margin sets them: 12px, regular,
    // the sorting headers' muted tone.
    const head = frame.querySelector("thead")!.className.split(" ")
    expect(head).toContain("[&_th]:font-normal")
    expect(head).toContain("[&_th]:text-secondary-foreground/80")
    expect(head).not.toContain("[&_th]:font-medium")

    // The note beside Total ROI at the row's 12px.
    const note = screen.getByText("On cash in")
    expect(note.className.split(" ")).toContain("text-xs")
  })

  it("sets the line sheet's view and form at the sheet's own sizes", async () => {
    const { user } = await renderWithToasts()
    const sheet = await viewLine(user, "Advisory Retainer")

    // The title at the sheet's 14px, as the Dashboard's sheets.
    const title = () =>
      sheet.querySelector<HTMLElement>("[data-slot=sheet-title]")!
    expect(title().className).not.toMatch(/text-(lg|base|xl)/)
    expect(sheet.querySelectorAll(OFF_SCALE)).toHaveLength(0)

    await user.click(within(sheet).getByRole("button", { name: "Edit Line" }))
    expect(title()).toHaveTextContent("Edit Line")
    expect(title().className).not.toMatch(/text-(lg|base|xl)/)
    expect(sheet.querySelectorAll(OFF_SCALE)).toHaveLength(0)
  })

  it("brings no off-scale size back in any source file", () => {
    const dir = "features/scenarios/components/pro-forma"
    for (const file of readdirSync(dir).filter(
      (name) => name.endsWith(".tsx") && !name.endsWith(".test.tsx")
    )) {
      const source = readFileSync(`${dir}/${file}`, "utf8")
      expect(source, file).not.toMatch(
        /(?<!-)\bfont-mono\b|\btext-(base|lg|xl|2xl|3xl)\b|text-\[\d+px\]/
      )
    }
  })
})
