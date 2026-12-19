import { readdirSync, readFileSync } from "node:fs"

import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { Toaster } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { USER } from "@/components/app-shell/data"
import { requestOpen } from "@/components/app-shell/open-requests"
import { ORDERS, PLANS } from "@/features/dashboard/components/data"
import {
  MONTHS,
  REFERENCE_MONTH,
} from "@/features/dashboard/components/kpi/data"
import { REVENUE_PLANS } from "@/features/dashboard/components/revenue/data"
import { OWNERS as MARGIN_TEAM } from "@/features/pnl/components/data"
import { GRID_SCROLL_FADE } from "@/hooks/use-grid-scroll-fade"

import {
  ALL_INVOICES,
  CUSTOMER_IDS,
  CUSTOMER_TINTS,
  CUSTOMERS,
  INVOICES,
  NEXT_NUMBER,
  OWNER_IDS,
  OWNERS,
  TODAY,
  WORK_ICONS,
  type Invoice,
} from "./data"
import { COLUMNS } from "./columns"
import { DESCRIPTION_MAX, NOTE_MAX } from "./form-schemas"
import { formatMoney } from "./format"
import { matchesStatus, totalsOf } from "./invoice-groups"
import { InvoiceManager } from "./invoice-manager"
import {
  balanceOf,
  balanceUsdOf,
  contactOf,
  isOpen,
  lateOf,
  nextStepOf,
  paidOf,
  promiseActive,
  statusOf,
  toneOf,
} from "./invoice-math"
import { FIELD_LABEL_LINE } from "./value-faces"

const steps = new Map(
  ALL_INVOICES.map((invoice) => [invoice.id, nextStepOf(invoice, ALL_INVOICES)])
)
const laneOf = (invoice: Invoice) => steps.get(invoice.id)?.lane
const open = ALL_INVOICES.filter(isOpen)
const ids = (invoices: Invoice[]) => invoices.map((invoice) => invoice.id)
const byId = new Map(ALL_INVOICES.map((invoice) => [invoice.id, invoice]))

/** The photo id inside an Unsplash URL, so sizes and params do not matter. */
const photoOf = (url: string | undefined) =>
  url?.match(/photo-[0-9a-f-]+/)?.[0] ?? null

const contacts = CUSTOMER_IDS.flatMap((id) => [
  CUSTOMERS[id].contact,
  ...CUSTOMERS[id].others,
])

describe("Margin's receivables", () => {
  // Red is an invoice more than 30 days late. One account is there; the page
  // should read as a business that mostly gets paid.
  it("keeps red the exception: one invoice past 30 days", () => {
    const count = (tone: string) =>
      open.filter((invoice) => toneOf(invoice) === tone).length
    expect(
      ids(open.filter((invoice) => toneOf(invoice) === "overdue"))
    ).toEqual(["inv-5850"])
    expect(count("late")).toBe(5)
    expect(count("disputed")).toBe(2)
    expect(count("collections")).toBe(1)
    expect(count("current")).toBe(12)
  })

  it("asks for five moves: collections, a call, two disputes and a resend", () => {
    const needs = open.filter((invoice) => laneOf(invoice) === "needs")
    expect(
      needs.map((invoice) => [invoice.id, steps.get(invoice.id)?.action]).sort()
    ).toEqual([
      ["inv-5850", "collections"],
      ["inv-6560", "call"],
      ["inv-7176", "resend"],
      ["inv-8024", "dispute"],
      ["inv-8088", "dispute"],
    ])
  })

  it("bills the Dashboard's catalog at its list prices", () => {
    expect(Object.keys(WORK_ICONS).sort()).toEqual(
      REVENUE_PLANS.map((plan) => plan.id).sort()
    )
    const planOf = new Map(
      REVENUE_PLANS.map((plan) => [
        plan.id,
        PLANS.find((option) => option.product === plan.name),
      ])
    )
    for (const invoice of INVOICES) {
      const plan = planOf.get(invoice.work)
      expect(plan, invoice.id).toBeDefined()
      expect(invoice.description.startsWith(plan!.product), invoice.id).toBe(
        true
      )
      expect(invoice.amount % plan!.unitPrice, invoice.id).toBe(0)
      const units = invoice.description.match(/(\d+) (seat|team|day)s?$/)
      if (units)
        expect(invoice.amount, invoice.id).toBe(
          Number(units[1]) * plan!.unitPrice
        )
    }
  })

  // The Dashboard's queue, invoice by invoice: the same number, buyer, face,
  // plan, amount and day, and its stage in this ledger's terms.
  it("carries every invoice of the Dashboard's queue", () => {
    for (const order of ORDERS) {
      const invoice = byId.get(`inv-${order.id.slice(4)}`)
      expect(invoice, order.id).toBeDefined()
      if (!invoice) continue
      const contact = contactOf(invoice)
      expect(contact.name, order.id).toBe(order.customer)
      expect(contact.avatar, order.id).toBe(order.image)
      expect(invoice.description, order.id).toMatch(
        new RegExp(`^${order.product}, ${order.quantity} `)
      )
      expect([invoice.amount, invoice.currency, invoice.issued]).toEqual([
        order.amount,
        "USD",
        order.date,
      ])
      const status = statusOf(invoice)
      if (order.status === "Paid") expect(status, order.id).toBe("paid")
      else
        expect(
          Math.round((paidOf(invoice) / invoice.amount) * 100),
          order.id
        ).toBe(order.progress)
      if (order.status === "Pending") {
        expect(status, order.id).toBe("due")
        expect(promiseActive(invoice), order.id).toBe(
          order.stage === "Payment Plan"
        )
      }
      if (order.status === "Review") expect(status, order.id).toBe("disputed")
      if (order.stage === "Past Due") expect(status, order.id).toBe("late")
      if (order.stage === "In Collections")
        expect(status, order.id).toBe("collections")
    }
  })

  it("is past due by the KPI row's November figure", () => {
    const november = MONTHS.find(
      (month) => month.month.getTime() === REFERENCE_MONTH.getTime()
    )
    const pastDue = open
      .filter((invoice) => matchesStatus(invoice, "pastDue", undefined))
      .reduce((sum, invoice) => sum + balanceUsdOf(invoice), 0)
    expect(pastDue).toBe(november?.pastDue)
    expect(open.filter((invoice) => lateOf(invoice) > 30)).toHaveLength(1)
  })

  it("numbers every invoice on one sequence that runs with the send day", () => {
    const sent = ALL_INVOICES.filter((invoice) => invoice.number !== null)
    const numbers = sent.map((invoice) => invoice.number)
    expect(new Set(numbers).size).toBe(numbers.length)
    const ordered = [...sent].sort((a, b) => a.number! - b.number!)
    for (let index = 1; index < ordered.length; index++)
      expect(
        ordered[index - 1].issued <= ordered[index].issued,
        `${ordered[index - 1].id} before ${ordered[index].id}`
      ).toBe(true)
    expect(NEXT_NUMBER).toBe(Math.max(...(numbers as number[])) + 1)
  })

  it("is owned by Margin's team, as the P&L names them", () => {
    const team = new Map(MARGIN_TEAM.map((person) => [person.id, person]))
    for (const id of OWNER_IDS) {
      const member = team.get(id)
      expect(member, id).toBeDefined()
      expect(OWNERS[id].name).toBe(member!.name)
      expect(OWNERS[id].role).toBe(member!.role)
      expect(photoOf(OWNERS[id].avatar)).toBe(photoOf(member!.avatar))
    }
    expect(OWNERS.mira.avatar).toBe(USER.avatar)
  })

  // Same face, same person: a Dashboard buyer keeps the queue's name and
  // portrait, nobody else here wears one of those, and no contact wears an
  // owner's face.
  it("shows each face as one person", () => {
    const buyers = new Map(
      ORDERS.map((order) => [photoOf(order.image), order.customer])
    )
    const owners = new Set(
      OWNER_IDS.map((id) => photoOf(OWNERS[id].avatar)).filter(Boolean)
    )
    for (const contact of contacts) {
      const photo = photoOf(contact.avatar)
      expect(owners.has(photo), contact.name).toBe(false)
      if (buyers.has(photo)) expect(contact.name).toBe(buyers.get(photo))
    }
    const faces = contacts.map((contact) => photoOf(contact.avatar))
    expect(new Set(faces).size).toBe(faces.length)
    expect(
      ORDERS.every((order) =>
        contacts.some((contact) => contact.name === order.customer)
      )
    ).toBe(true)
  })

  it("has nothing sent, opened, reminded or paid after the demo's day", () => {
    for (const invoice of ALL_INVOICES) {
      const days = [
        ...invoice.sent,
        ...invoice.opens,
        ...invoice.reminders,
        ...invoice.payments.map((payment) => payment.day),
      ]
      for (const day of days) expect(day <= TODAY, invoice.id).toBe(true)
    }
  })
})

// recharts' ResponsiveContainer measures itself with getBoundingClientRect on
// mount, and jsdom lays nothing out, so the invoice sheet's payment chart
// measures 0x0 and recharts warns. Only chart containers get a size, as in
// the Budgets tests.
const measure = HTMLElement.prototype.getBoundingClientRect

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return this.classList.contains("recharts-responsive-container")
        ? new DOMRect(0, 0, 509, 128)
        : measure.call(this)
    }
  )
})

afterEach(() => {
  vi.restoreAllMocks()
})

// The grid's scroll area settles in an effect after mount; the async act lets
// it, so no state update lands outside a test's await.
async function renderManager() {
  const user = userEvent.setup()
  await act(async () => {
    render(
      <>
        <InvoiceManager />
        <Toaster />
      </>
    )
  })
  return { user }
}

describe("InvoiceManager", () => {
  // The controls after the search sit at the toolbar's right edge by their
  // own width, so on a slow device Filter stepped left as the rest arrived.
  // They show once the marker that ends them is in the document.
  it("holds the toolbar's right-hand group until its last control has arrived", async () => {
    await renderManager()

    const group = screen.getByRole("group", { name: "Timeline window" })
      .parentElement as HTMLElement
    expect(group.className).toContain(
      "[&:not(:has(>[data-group-end]))]:invisible"
    )
    expect(group.lastElementChild).toHaveAttribute("data-group-end")
    expect(group.lastElementChild).toHaveAttribute("hidden")

    // Export and New Invoice, at the frame header's right edge, the same way
    // (sixth stability audit, 2026-11-17).
    const actions = screen.getByRole("button", { name: "New Invoice" })
      .parentElement as HTMLElement
    expect(actions.className).toContain(
      "[&:not(:has(>[data-actions-end]))]:invisible"
    )
    expect(actions.lastElementChild).toHaveAttribute("data-actions-end")
    expect(actions.lastElementChild).toHaveAttribute("hidden")
    expect(actions).toContainElement(
      screen.getByRole("button", { name: "Export" })
    )

    // The pager's page buttons are placed the same way, in the footer.
    const pager = document.querySelector("[data-slot=data-grid-pagination]")
      ?.parentElement as HTMLElement
    expect(pager.className).toContain(
      "[&:not(:has(>[data-pager-end]))]:invisible"
    )
    expect(pager.lastElementChild).toHaveAttribute("data-pager-end")
    expect(pager.lastElementChild).toHaveAttribute("hidden")
  })

  // 采购口径的四张卡（2026-11-27）：卡片换成「现存量／需补货／到货待检／出库数量」，
  // 数字仍是发票演示数据的映射，所以这里只钉「每张卡读的是哪一路 figures」。
  it("reads the four cards from the open invoices", async () => {
    await renderManager()
    // 卡片读的是页面当前口径（默认筛选下是全量），所以这里用 ALL_INVOICES，
    // 而不是只算 open 子集 —— 否则「现存量」那张的 expected 桶对不上。
    const figures = totalsOf(ALL_INVOICES, steps)
    for (const [title, figure] of [
      ["现存量", figures.expected],
      ["需补货", figures.needs],
      ["到货待检", figures.waiting],
      ["出库数量", figures.fourth],
    ] as const) {
      const card = screen.getByRole("region", { name: title })
      expect(within(card).getByText(formatMoney(figure.usd))).toBeVisible()
      expect(
        within(card).getByText(
          `${figure.count} ${figure.count === 1 ? "invoice" : "invoices"}`
        )
      ).toBeVisible()
    }
    expect(figures.needs.count).toBe(5)
  })

  it("opens on what needs you, with Margin's customers and owners", async () => {
    await renderManager()
    expect(
      screen.getByText(
        "Your move: one for collections, a call, an invoice nobody opened and two disputes"
      )
    ).toBeVisible()
    expect(screen.getAllByText("Kite Fitness")[0]).toBeVisible()
    expect(screen.getAllByText("Mira Stone")[0]).toBeVisible()
    expect(screen.getByText("Call Jonah Price")).toBeVisible()
  })

  it("narrows to a customer on search", async () => {
    const { user } = await renderManager()
    await user.type(
      screen.getByPlaceholderText("Search invoices, customers…"),
      "Lumen"
    )
    expect(screen.queryByText("Kite Fitness")).not.toBeInTheDocument()
    expect(screen.getAllByText("Lumen Labs")[0]).toBeVisible()
  })
})

// What changed besides the data, each to keep the block as reui.io draws it
// in Margin's Mira primitives; see docs/DECISIONS.md.
describe("InvoiceManager in Mira", () => {
  // The server cannot measure, so its HTML carries the mark PREFILL's CSS
  // keys on; the mounted grid has measured and drops it. PREFILL names the
  // column it widens, so the autoSize column is pinned here.
  it("marks the grid on the server and not once mounted", async () => {
    expect(
      COLUMNS.filter((column) => column.meta?.autoSize).map(
        (column) => column.id
      )
    ).toEqual(["timeline"])
    expect(renderToString(<InvoiceManager />)).toContain('data-prefill=""')

    await renderManager()

    expect(document.querySelector("[data-prefill]")).toBeNull()
  })

  // Mira's Avatar sets `data-[size=sm]:size-6`, which outranks the block's
  // plain `size-4`; the block's size is restated under that variant.
  it("draws a contact's face at the block's 16px", async () => {
    await renderManager()
    const face = screen
      .getAllByText("Owen Brooks")[0]
      .parentElement?.querySelector("[data-slot=avatar]")
    expect(face?.className).toContain("data-[size=sm]:size-4")
  })

  // The search is 28px; the block's `sm` controls are 24px in Mira, so they
  // take the default size and the bar is one height, as on Budgets.
  it("keeps the toolbar's controls at the search's height", async () => {
    await renderManager()
    for (const name of ["Show invoices", "Group rows by"])
      expect(screen.getByRole("combobox", { name })).toHaveAttribute(
        "data-size",
        "default"
      )
  })

  // ReUI's c-icon-tile-15, as on Budgets' health cards: the soft variant with
  // the customer's one text colour class and no inset override, so the tile
  // keeps its ring around the bordered inner card.
  it("marks each row on the soft tile, tinted by its customer", async () => {
    await renderManager()
    const row = screen
      .getByRole("button", { name: /^Open INV-5850/ })
      .closest("tr")
    const tile = row?.querySelector("[data-slot=icon-tile]")
    expect(tile).toHaveAttribute("data-variant", "soft")
    expect(tile).toHaveAttribute("data-size", "sm")
    expect(tile?.className).toContain(CUSTOMER_TINTS.kite.split(" ")[0])
    expect(tile?.className).not.toContain("--icon-tile-inset:0px")
  })

  // From md the frame is capped at the shell's height and only the scroll
  // viewport gives, so the block's sticky column header and the pagination
  // stay on screen. jsdom lays nothing out, so the chain of classes is held:
  // the cap on the frame, a shrinkable column on every box down to the
  // scroll area, and the scroll area's own wrapper as the panel's child.
  it("fits the window from md and scrolls the rows inside", async () => {
    await renderManager()
    const frame = document.querySelector("[data-slot=frame]")
    const panel = document.querySelector("[data-slot=frame-panel]")
    const area = document.querySelector("[data-slot=data-grid-scroll-area]")
    expect(frame?.className).toContain("md:max-h-full")
    for (const name of ["md:flex", "md:min-h-0", "md:flex-col"]) {
      expect(panel?.className).toContain(name)
      expect(area?.className).toContain(name)
    }
    expect(panel?.className).toContain(
      "md:[&>div:has(>[data-slot=data-grid-scroll-area])]:min-h-0"
    )
    expect(area?.parentElement?.parentElement).toBe(panel)
    expect(area?.parentElement?.tagName).toBe("DIV")
  })

  // As Project Budget scrolls: no vertical scrollbar, and the rows fade at
  // an edge while more sit past it, under the shared mask.
  it("scrolls with no vertical bar, under the edge fade", async () => {
    await renderManager()
    const area = document.querySelector("[data-slot=data-grid-scroll-area]")
    expect(area?.className).toContain(GRID_SCROLL_FADE)
    expect(
      document.querySelector(
        "[data-slot=data-grid-scrollbar][data-orientation=vertical]"
      )
    ).toBeNull()
  })

  it("draws the invoice form's labels one line tall", async () => {
    const { user } = await renderManager()
    // The drafts sit past the first page; Remy Laurent's is Northwind's.
    await user.type(
      screen.getByPlaceholderText("Search invoices, customers…"),
      "Remy"
    )
    await user.click(
      screen.getAllByRole("button", { name: "Review and Send" })[0]
    )
    const label = await screen.findByText("Customer", {
      selector: "[data-slot=field-label]",
    })
    expect(label.closest("form")?.className).toContain(FIELD_LABEL_LINE)
  })
})

type User = ReturnType<typeof userEvent.setup>

/** Sonner keeps earlier tests' toasts, so Undo is pressed in a toast's own. */
async function undoToast(user: User, description: string) {
  const toast = (await screen.findByText(description)).closest<HTMLElement>(
    "[data-sonner-toast]"
  )!
  await user.click(within(toast).getByRole("button", { name: "Undo" }))
}

/** Opens New Invoice and hands back its sheet. */
async function openNewInvoice(user: User) {
  await user.click(screen.getByRole("button", { name: "New Invoice" }))
  return screen.findByRole("dialog")
}

/** Northwind Studio, two Growth Plan seats at list price. */
async function fillNewInvoice(user: User, sheet: HTMLElement) {
  await user.click(within(sheet).getByRole("combobox", { name: "Customer" }))
  await user.click(
    await screen.findByRole("option", { name: /Northwind Studio/ })
  )
  await user.type(
    within(sheet).getByLabelText("Description"),
    "Growth Plan, 2 seats"
  )
  await user.type(within(sheet).getByLabelText("Amount"), "3260")
}

/** The status menu's count, all invoices in the ledger. */
const ledgerCount = () =>
  screen.getByRole("combobox", { name: "Show invoices" }).textContent

// Add is Margin's New Invoice over the block's own form; view and edit are
// the block's: a row's customer opens the invoice, its menu edits it.
describe("Invoice CRUD", () => {
  it("refuses a New Invoice with nothing in it, on its first bad field", async () => {
    const { user } = await renderManager()
    const sheet = await openNewInvoice(user)
    expect(within(sheet).getByText("New Invoice")).toBeInTheDocument()

    await user.click(within(sheet).getByRole("button", { name: "Save Draft" }))

    expect(within(sheet).getByText("Pick the customer to bill.")).toBeVisible()
    expect(
      within(sheet).getByText("Say what the invoice is for.")
    ).toBeVisible()
    expect(within(sheet).getByText("Enter the amount.")).toBeVisible()
    expect(
      within(sheet).getByRole("combobox", { name: "Customer" })
    ).toHaveFocus()
  })

  it("adds a draft under its customer's owner, and Undo takes it out", async () => {
    const { user } = await renderManager()
    expect(ledgerCount()).toContain("171")
    const sheet = await openNewInvoice(user)
    await fillNewInvoice(user, sheet)
    expect(
      within(sheet).getByRole("combobox", { name: "Owner" })
    ).toHaveTextContent("Anika Rao")

    await user.click(within(sheet).getByRole("button", { name: "Save Draft" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    const toast = "Growth Plan, 2 seats for Northwind Studio, $3,260."
    expect(await screen.findByText(toast)).toBeInTheDocument()
    expect(ledgerCount()).toContain("172")
    await undoToast(user, toast)
    await waitFor(() => expect(ledgerCount()).toContain("171"))
  })

  it("sends a new invoice at once, under the next number", async () => {
    const { user } = await renderManager()
    const sheet = await openNewInvoice(user)
    await fillNewInvoice(user, sheet)

    await user.click(
      within(sheet).getByRole("button", { name: "Send Invoice" })
    )

    expect(
      await screen.findByText("INV-8141 to Clara Diaz, due Dec 4.")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /^Open INV-8141, Northwind Studio/ })
    ).toBeInTheDocument()
  })

  it("views an invoice from its row and edits it from the view", async () => {
    const { user } = await renderManager()
    await user.click(screen.getByRole("button", { name: /^Open INV-7668/ }))
    const sheet = await screen.findByRole("dialog")
    expect(
      within(sheet).getByRole("heading", { name: "Northwind Studio" })
    ).toBeInTheDocument()

    await user.click(
      within(sheet).getByRole("button", { name: "More actions for INV-7668" })
    )
    await user.click(
      await screen.findByRole("menuitem", { name: "Edit Invoice" })
    )
    expect(await within(sheet).findByText("Edit INV-7668")).toBeInTheDocument()
    const description = within(sheet).getByLabelText("Description")
    await user.clear(description)
    await user.type(description, "Advisory Retainer, 3 days, October")
    await user.click(
      within(sheet).getByRole("button", { name: "Save Changes" })
    )

    expect(await screen.findByText("INV-7668, $4,020.")).toBeInTheDocument()
  })
})

/** The control's Field, which carries the refused state for its label. */
const fieldOf = (control: HTMLElement) =>
  control.closest<HTMLElement>("[data-slot=field]")

/** A refused control, marked on itself and on its Field. */
function expectRefused(control: HTMLElement) {
  expect(control).toHaveAttribute("aria-invalid", "true")
  expect(fieldOf(control)).toHaveAttribute("data-invalid", "true")
}

function expectAccepted(control: HTMLElement) {
  expect(control).not.toHaveAttribute("aria-invalid", "true")
  expect(fieldOf(control)).not.toHaveAttribute("data-invalid", "true")
}

/** The ledger's count read past the open sheet, which hides the page from
 *  the accessibility tree while it is up. */
const ledgerBehindSheet = () =>
  screen.getByRole("combobox", { name: "Show invoices", hidden: true })
    .textContent

/** Opens an invoice's view from its row and hands back the sheet. */
async function openInvoice(user: User, label: string) {
  await user.click(
    screen.getByRole("button", { name: new RegExp(`^Open ${label}`) })
  )
  return screen.findByRole("dialog")
}

// Every form validates on the client with its schema, the shadcn way: a
// refused save marks each bad field and its label, says what to do under it,
// focuses the first one and keeps the record as it was; fixing a value clears
// its message at once.
describe("Form validation", () => {
  // 2026-11-17, standard type in every sheet: the CLI's NumberField sets
  // 14px at every width; its figure takes the Input's, 12px from md.
  it("sets the amount's figure at the Input's size", async () => {
    const { user } = await renderManager()
    const sheet = await openNewInvoice(user)
    const amount = within(sheet).getByLabelText("Amount")
    expect(amount.className.split(" ")).toEqual(
      expect.arrayContaining(["tabular-nums", "md:text-xs/relaxed"])
    )
  })

  it("marks every refused field of a New Invoice and saves once they are fixed", async () => {
    const { user } = await renderManager()
    const sheet = await openNewInvoice(user)
    const customer = within(sheet).getByRole("combobox", { name: "Customer" })
    const description = within(sheet).getByLabelText("Description")
    const amount = within(sheet).getByLabelText("Amount")

    await user.click(
      within(sheet).getByRole("button", { name: "Send Invoice" })
    )

    expect(
      await within(sheet).findByText("Pick the customer to bill.")
    ).toBeVisible()
    for (const control of [customer, description, amount])
      expectRefused(control)
    expect(customer).toHaveFocus()
    expect(ledgerBehindSheet()).toContain("171")
    expect(screen.getByRole("dialog")).toBe(sheet)

    await user.click(customer)
    await user.click(
      await screen.findByRole("option", { name: /Northwind Studio/ })
    )
    await waitFor(() =>
      expect(within(sheet).queryByText("Pick the customer to bill.")).toBeNull()
    )
    expectAccepted(customer)

    await user.type(description, "Growth Plan, 3 seats")
    await waitFor(() =>
      expect(
        within(sheet).queryByText("Say what the invoice is for.")
      ).toBeNull()
    )
    expectAccepted(description)

    await user.type(amount, "4890")
    await waitFor(() =>
      expect(within(sheet).queryByText("Enter the amount.")).toBeNull()
    )
    expectAccepted(amount)

    await user.click(within(sheet).getByRole("button", { name: "Save Draft" }))
    expect(
      await screen.findByText(
        "Growth Plan, 3 seats for Northwind Studio, $4,890."
      )
    ).toBeInTheDocument()
    expect(ledgerCount()).toContain("172")
  })

  it("refuses a description past its length", async () => {
    const { user } = await renderManager()
    const sheet = await openNewInvoice(user)
    await fillNewInvoice(user, sheet)
    const description = within(sheet).getByLabelText("Description")
    await user.clear(description)
    await user.click(description)
    await user.paste("x".repeat(DESCRIPTION_MAX + 1))

    await user.click(within(sheet).getByRole("button", { name: "Save Draft" }))

    expect(
      await within(sheet).findByText(
        `Keep the description under ${DESCRIPTION_MAX} characters.`
      )
    ).toBeVisible()
    expectRefused(description)
    expect(description).toHaveFocus()
    expect(ledgerBehindSheet()).toContain("171")

    await user.type(description, "{Backspace}")
    await waitFor(() => expectAccepted(description))
  })

  it("keeps an edit at or above what is already paid", async () => {
    const { user } = await renderManager()
    const invoice = byId.get("inv-8088")!
    const paid = formatMoney(paidOf(invoice) + invoice.credit, "USD")
    const sheet = await openInvoice(user, "INV-8088")
    await user.click(
      within(sheet).getByRole("button", { name: "More actions for INV-8088" })
    )
    await user.click(
      await screen.findByRole("menuitem", { name: "Edit Invoice" })
    )
    await within(sheet).findByText("Edit INV-8088")
    const amount = within(sheet).getByLabelText("Amount")
    await user.clear(amount)
    await user.type(amount, "100")

    await user.click(
      within(sheet).getByRole("button", { name: "Save Changes" })
    )

    const message = `At least the ${paid} already paid or credited.`
    expect(await within(sheet).findByText(message)).toBeVisible()
    expectRefused(amount)
    expect(amount).toHaveFocus()
    expect(within(sheet).getByText("Edit INV-8088")).toBeInTheDocument()

    await user.clear(amount)
    await user.type(amount, String(invoice.amount))
    await waitFor(() => expect(within(sheet).queryByText(message)).toBeNull())
    expectAccepted(amount)
  })

  it("refuses a payment that is empty or more than is owed", async () => {
    const { user } = await renderManager()
    const invoice = byId.get("inv-6560")!
    const owed = formatMoney(balanceOf(invoice), invoice.currency)
    const sheet = await openInvoice(user, "INV-6560")
    await user.click(
      within(sheet).getByRole("button", { name: "Record Payment" })
    )
    const amount = await screen.findByLabelText("Amount received")
    const form = amount.closest("form")!
    await user.clear(amount)

    await user.click(within(form).getByRole("button", { name: "Record" }))

    expect(
      await within(form).findByText("Enter the amount received.")
    ).toBeVisible()
    expectRefused(amount)
    expect(amount).toHaveFocus()

    // Typed past the balance, the amount stays as typed for the schema to
    // refuse, rather than clamping to it on blur.
    await user.type(amount, String(balanceOf(invoice) + 50))
    await user.click(within(form).getByRole("button", { name: "Record" }))
    const over = `No more than the ${owed} owed.`
    expect(await within(form).findByText(over)).toBeVisible()
    expectRefused(amount)
    expect(amount).toHaveFocus()
    expect(screen.getByRole("dialog", { name: "Record Payment" })).toBe(
      form.closest("[role=dialog]")
    )

    await user.clear(amount)
    await user.type(amount, String(balanceOf(invoice)))
    await waitFor(() => expect(within(form).queryByText(over)).toBeNull())
    expectAccepted(amount)

    await user.click(within(form).getByRole("button", { name: "Record" }))
    expect(
      await screen.findByText(
        `${owed} by bank transfer. INV-6560 is paid in full.`
      )
    ).toBeInTheDocument()
  })

  it("asks a disputed call what they question, and only then", async () => {
    const { user } = await renderManager()
    const sheet = await openInvoice(user, "INV-6560")
    await user.click(within(sheet).getByRole("button", { name: "Log Call" }))
    const outcome = await screen.findByRole("group", { name: "Outcome" })
    const form = outcome.closest("form")!
    await user.click(within(outcome).getByRole("button", { name: "Disputed" }))
    const note = within(form).getByLabelText("What they question")

    await user.click(within(form).getByRole("button", { name: "Log Call" }))

    expect(
      await within(form).findByText("Say what they question.")
    ).toBeVisible()
    expectRefused(note)
    expect(note).toHaveFocus()

    // The rule turns on the outcome: no answer needs no note.
    await user.click(within(outcome).getByRole("button", { name: "No Answer" }))
    await waitFor(() =>
      expect(within(form).queryByText("Say what they question.")).toBeNull()
    )
    expectAccepted(within(form).getByLabelText("Note"))

    await user.click(within(outcome).getByRole("button", { name: "Disputed" }))
    expect(
      await within(form).findByText("Say what they question.")
    ).toBeVisible()
    await user.type(note, "Seats on the annual plan")
    await waitFor(() =>
      expect(within(form).queryByText("Say what they question.")).toBeNull()
    )
    expectAccepted(note)

    await user.click(within(form).getByRole("button", { name: "Log Call" }))
    expect(
      await screen.findByText("Jonah Price disputed the invoice on a call.")
    ).toBeInTheDocument()
  })

  it("refuses a call note past its length", async () => {
    const { user } = await renderManager()
    const sheet = await openInvoice(user, "INV-6560")
    await user.click(within(sheet).getByRole("button", { name: "Log Call" }))
    const outcome = await screen.findByRole("group", { name: "Outcome" })
    const form = outcome.closest("form")!
    const note = within(form).getByLabelText("Note")
    await user.click(note)
    await user.paste("x".repeat(NOTE_MAX + 1))

    await user.click(within(form).getByRole("button", { name: "Log Call" }))

    const message = `Keep the note under ${NOTE_MAX} characters.`
    expect(await within(form).findByText(message)).toBeVisible()
    expectRefused(note)
    expect(note).toHaveFocus()

    await user.type(note, "{Backspace}")
    await waitFor(() => expect(within(form).queryByText(message)).toBeNull())
    expectAccepted(note)
  })

  it("settles a dispute with a credit less than what is owed", async () => {
    const { user } = await renderManager()
    const invoice = byId.get("inv-8088")!
    const owed = formatMoney(balanceOf(invoice), invoice.currency)
    const sheet = await openInvoice(user, "INV-8088")
    await user.click(
      within(sheet).getByRole("button", { name: "Settle Dispute" })
    )
    const outcome = await screen.findByRole("group", { name: "Outcome" })
    const form = outcome.closest("form")!
    await user.click(
      within(outcome).getByRole("button", { name: "Credit Part" })
    )
    const credit = within(form).getByLabelText("Credit note")

    await user.click(within(form).getByRole("button", { name: "Settle" }))

    expect(await within(form).findByText("Enter the credit.")).toBeVisible()
    expectRefused(credit)
    expect(credit).toHaveFocus()

    await user.type(credit, String(balanceOf(invoice)))
    const whole = `Less than the ${owed} owed; void it instead.`
    expect(await within(form).findByText(whole)).toBeVisible()

    await user.clear(credit)
    await user.type(credit, "500")
    await waitFor(() => expect(within(form).queryByText(whole)).toBeNull())
    expectAccepted(credit)

    await user.click(within(form).getByRole("button", { name: "Settle" }))
    expect(
      await screen.findByText(
        `${formatMoney(500, invoice.currency)} credited; reminders resume on the rest.`
      )
    ).toBeInTheDocument()
  })
})

// 2026-11-16: the header's notification feed tells of Summit Outdoor's
// payment; following it opens INV-8140 here
// (components/app-shell/open-requests.ts).
describe("InvoiceManager: an invoice a notification names", () => {
  it("opens INV-8140, paid today", async () => {
    requestOpen("invoice", "inv-8140")
    await renderManager()
    const sheet = await screen.findByRole("dialog")
    expect(within(sheet).getAllByText(/INV-8140/).length).toBeGreaterThan(0)
    expect(within(sheet).getAllByText(/Summit Outdoor/).length).toBeGreaterThan(
      0
    )
  })
})

// 2026-11-17, the developer's request, as for Controls ("перепроверь весь
// текст и сделай standard font family и standard font size как на странице
// Dashboard"): Inter throughout, at the primitives' own sizes and the
// Dashboard's. The sheets render on demand, so their source is read too.
describe("Receivables type", () => {
  it("sets the page and its invoice sheet at the standard sizes", async () => {
    const { user } = await renderManager()
    const frame = document.querySelector("[data-slot=frame]") as HTMLElement
    expect(
      frame.querySelectorAll(
        '[class*="font-mono"], [class*="text-lg"], [class*="text-base"], [class*="text-xl"]'
      )
    ).toHaveLength(0)
    // The open-invoice count is a badge at a badge's own 12px, not 10px.
    expect(
      frame.querySelectorAll('tbody [class*="text-[0.625rem]"]')
    ).toHaveLength(0)
    // A balance is its row's main line, 14px medium, as the Dashboard's
    // amounts are; a card's figure is the Dashboard's KPI figure, 24px.
    const balance = within(frame).getAllByText("$4,350")[0]
    expect(balance.className).toContain("text-sm")
    expect(balance.className).toContain("font-medium")
    expect(screen.getByText("$26,920").className).toContain("text-2xl")

    // A sheet's title at the sheet's own size, as the Dashboard's.
    await user.click(screen.getByRole("button", { name: /^Open INV-5850/ }))
    const sheet = await screen.findByRole("dialog")
    const title = sheet.querySelector("[data-slot=sheet-title]") as HTMLElement
    expect(title.className).not.toMatch(/text-(lg|base)/)
  })

  it("sets the invoice form at the field's sizes", async () => {
    const { user } = await renderManager()
    const sheet = await openNewInvoice(user)
    const title = sheet.querySelector("[data-slot=sheet-title]") as HTMLElement
    expect(title.className).not.toMatch(/text-(lg|base)/)
    // A person alone in a select takes the field's 12px, as USD and Net 30.
    const owner = within(sheet).getByRole("combobox", { name: "Owner" })
    const name = within(owner).getByText("Mira Stone")
    expect(name.className.split(" ")).not.toContain("text-sm")
  })

  it("brings no off-standard size back in the sources", () => {
    const dir = "features/receivables/components"
    for (const file of readdirSync(dir).filter(
      (item) => item.endsWith(".tsx") && !item.endsWith(".test.tsx")
    )) {
      const source = readFileSync(`${dir}/${file}`, "utf8")
      expect(source, file).not.toMatch(
        /(?<!-)\bfont-mono\b|\btext-(lg|base|xl)\b|text-\[\d[\d.]*(px|rem)\]|fontSize: 11\b/
      )
    }
  })
})
