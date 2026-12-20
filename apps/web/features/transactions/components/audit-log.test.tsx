import { readdirSync, readFileSync } from "node:fs"

import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Toaster } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as z from "zod"

// event-sheet 用 useRouter().refresh() 在删改后刷新；测试里没有 App Router。
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
}))

import { USER } from "@/components/app-shell/data"
import { requestOpen } from "@/components/app-shell/open-requests"
import { MONTHS as CASH_MONTHS } from "@/features/cash-flow/components/data"
import { ORDERS } from "@/features/dashboard/components/data"
import { MONTHS } from "@/features/dashboard/components/kpi/data"
import {
  CHART_MONTHS,
  REVENUE,
  REVENUE_PLANS,
} from "@/features/dashboard/components/revenue/data"
import { OWNERS as MARGIN_TEAM } from "@/features/pnl/components/data"
import {
  ALL_INVOICES,
  CURRENCIES,
  CUSTOMERS,
} from "@/features/receivables/components/data"

import { inRange, relatedEvents, reviewState } from "./audit-query"
import { AuditLog } from "./audit-log"
import {
  ACTORS,
  CHANGES,
  EVENTS,
  formatMoney,
  JOURNAL_SIGN_OFF_REASON,
  REFERENCE_DATE,
  TIME_RANGE_ORDER,
  type ChangeKey,
  type Outcome,
} from "./data"
import {
  blankDraft,
  draftOf,
  editEntry,
  entryFromDraft,
  entrySchema,
  highestEntryNumber,
  isEditable,
  needsSignOff,
  signOffIn,
  type EntryDraft,
} from "./entry-draft"
import { TransactionsActions } from "./header-actions"
import { SaveViewDialog } from "./save-view-dialog"
import { FIELD_LABEL_LINE } from "./value-faces"

/** What the entry form refuses, as it shows it: each field's first message. */
function refused(draft: EntryDraft) {
  const result = entrySchema.safeParse(draft)
  if (result.success) return {}
  const { fieldErrors } = z.flattenError(result.error)
  return Object.fromEntries(
    Object.entries(fieldErrors).map(([field, messages]) => [
      field,
      messages?.[0],
    ])
  )
}

/** A refused control and the Field around it both say so. */
function expectRefused(control: HTMLElement, message: string) {
  expect(control).toHaveAttribute("aria-invalid", "true")
  expect(control.closest("[data-slot=field]")).toHaveAttribute(
    "data-invalid",
    "true"
  )
  expect(
    within(control.closest<HTMLElement>("[data-slot=field]")!).getByText(
      message
    )
  ).toBeVisible()
}

/** A control a save accepts: no mark on it or its Field. */
function expectAccepted(control: HTMLElement) {
  expect(control).toHaveAttribute("aria-invalid", "false")
  expect(control.closest("[data-slot=field]")).toHaveAttribute(
    "data-invalid",
    "false"
  )
}

/** The photo id inside an Unsplash URL, so sizes and params do not matter. */
const photoOf = (url: string | undefined) =>
  url?.match(/photo-[0-9a-f-]+/)?.[0] ?? null

const countOf = (outcome: Outcome, range: (typeof TIME_RANGE_ORDER)[number]) =>
  inRange(EVENTS, range).filter((event) => event.outcome === outcome).length

/** Lines a CodeBlock spec names, "4,6" or "5,7-8", as line numbers. */
const linesOf = (spec?: string) =>
  (spec ?? "")
    .split(",")
    .filter(Boolean)
    .flatMap((part) => {
      const [from, to = from] = part.split("-").map(Number)
      return Array.from({ length: to - from + 1 }, (_, i) => from + i)
    })

describe("Transactions data", () => {
  // The block's tones stay; the figures keep problems to a few rows. The last
  // day is the block's hand-written story (three blocked attempts and a failed
  // run among 24 entries), so the share is held over the week and the month.
  it("keeps red the exception: 94 posted, 4 blocked, 2 failed this week", () => {
    expect(countOf("success", "7d")).toBe(94)
    expect(countOf("denied", "7d")).toBe(4)
    expect(countOf("failed", "7d")).toBe(2)
    for (const range of ["7d", "30d"] as const) {
      const all = inRange(EVENTS, range).length
      const problems = countOf("denied", range) + countOf("failed", range)
      expect(problems / all, range).toBeLessThan(0.12)
    }
  })

  it("queues four open blocks this week, two from a new network", () => {
    const open = inRange(EVENTS, "7d").filter(
      (event) => event.outcome === "denied" && !event.reviewedBy
    )
    expect(open).toHaveLength(4)
    expect(open.filter((event) => event.ip === "203.0.113.57")).toHaveLength(2)
    expect(open.every((event) => reviewState(event) === "needs_review")).toBe(
      true
    )
  })

  it("is acted by Margin's team, as the P&L names them", () => {
    const team = new Map(MARGIN_TEAM.map((person) => [person.id, person]))
    for (const actor of Object.values(ACTORS)) {
      if (actor.kind !== "human") continue
      const member = team.get(actor.id)
      expect(member, actor.id).toBeDefined()
      expect(actor.name).toBe(member!.name)
      expect(actor.role).toBe(member!.role)
      expect(photoOf(actor.avatar)).toBe(photoOf(member!.avatar))
    }
    expect(ACTORS.mira.name).toBe(USER.name)
  })

  // 2026-11-16, the developer's request: portraits, not initials. Each
  // person wears one, and no two people share it.
  it("gives every person a portrait of their own", () => {
    const people = Object.values(ACTORS).filter(
      (actor) => actor.kind === "human"
    )
    const faces = people.map((person) => photoOf(person.avatar))
    expect(faces.every(Boolean), faces.join()).toBe(true)
    expect(new Set(faces).size).toBe(people.length)
  })

  it("resolves every entry's actor and diff, and nothing is after today", () => {
    const now = Date.parse(REFERENCE_DATE)
    for (const event of EVENTS) {
      expect(ACTORS[event.actorId], event.id).toBeDefined()
      expect(Date.parse(event.at), event.id).toBeLessThanOrEqual(now)
      if (event.reviewedAt)
        expect(Date.parse(event.reviewedAt), event.id).toBeLessThanOrEqual(now)
      if (event.resource.type === "run")
        expect(event.resource.id, event.id).toMatch(/^PAY-\d+$/)
      if (!event.changeKey) continue
      const change = CHANGES[event.changeKey]
      const lines = change.code.split("\n").length
      for (const line of [...linesOf(change.added), ...linesOf(change.removed)])
        expect(line, event.changeKey).toBeLessThanOrEqual(lines)
    }
    expect(new Set(EVENTS.map((event) => event.id)).size).toBe(EVENTS.length)
  })

  it("follows PAY-311 through one request, from n8n to its release", () => {
    const release = EVENTS.find((event) => event.id === "TXN-9f3a21")!
    const { request } = relatedEvents(release, EVENTS)
    expect(request.map((event) => event.actorId).sort()).toEqual([
      "n8n",
      "paypal",
      "paypal",
    ])
  })
})

/** The first whole day inside the 30-day window the log keeps. */
const FIRST_DAY = new Date(Date.parse(REFERENCE_DATE) - 29 * 86_400_000)
  .toISOString()
  .slice(0, 10)

const ledger = EVENTS.filter((event) => event.resource.type === "invoice")
const dayOf = (event: { at: string }) => event.at.slice(0, 10)
const entriesFor = (id: string, actions: string[]) =>
  ledger.filter(
    (event) => event.resource.name === id && actions.includes(event.action)
  )
const PAYMENT_ACTIONS = ["payment.receive", "payment.capture"]

/** The last number a diff gives `field`: its value after the change. */
const lastOf = (key: ChangeKey, field: string) =>
  Number(
    [...CHANGES[key].code.matchAll(new RegExp(`${field}: ([\\d.]+)`, "g"))].at(
      -1
    )?.[1]
  )

describe("Transactions on the Dashboard's figures", () => {
  it("issues every Dashboard invoice of the month on its day, at its amount", () => {
    const recent = ORDERS.filter((order) => order.date >= FIRST_DAY)
    expect(recent.length).toBe(23)
    for (const order of recent) {
      const [issue] = entriesFor(order.id, ["invoice.issue"])
      expect(issue, order.id).toBeDefined()
      expect(dayOf(issue)).toBe(order.date)
      expect(issue.summary).toContain(formatMoney(order.amount, "USD"))
      // Receivables bills the buyer's company; the Dashboard names the buyer.
      const company = Object.values(CUSTOMERS).find((customer) =>
        [customer.contact, ...customer.others].some(
          (person) => person.name === order.customer
        )
      )
      expect(company, order.id).toBeDefined()
      expect(issue.summary).toContain(`${order.id} to ${company!.name}:`)
      // Receivables' own record id, so the sheet's Record ID is that page's.
      expect(issue.resource.id).toBe(`inv-${order.id.slice(4)}`)
    }
  })

  it("posts each payment Receivables records, on its day and at its amount", () => {
    let recorded = 0
    for (const invoice of ALL_INVOICES)
      for (const payment of invoice.payments) {
        if (payment.day < FIRST_DAY) continue
        recorded += 1
        const match = entriesFor(`INV-${invoice.number}`, PAYMENT_ACTIONS).find(
          (event) =>
            dayOf(event) === payment.day &&
            event.summary.includes(
              formatMoney(payment.amount, invoice.currency)
            )
        )
        expect(match, `${invoice.number} ${payment.id}`).toBeDefined()
        expect(match!.actorId).toBe(
          payment.method === "card" ? "stripe" : "n8n"
        )
      }
    const posted = ledger.filter(
      (event) =>
        PAYMENT_ACTIONS.includes(event.action) && dayOf(event) >= FIRST_DAY
    )
    expect(posted).toHaveLength(recorded)
  })

  it("reads each queue stage: collected, clearing, partial, disputed, collections", () => {
    for (const order of ORDERS.filter((item) => item.date >= FIRST_DAY)) {
      const paid = entriesFor(order.id, PAYMENT_ACTIONS).map((e) => e.summary)
      if (order.stage === "Collected")
        expect(paid.join(" "), order.id).toContain("paid in full")
      if (order.stage === "Clearing")
        expect(paid.join(" "), order.id).toContain("still clearing")
      if (order.status === "Review")
        expect(entriesFor(order.id, ["dispute.open"]), order.id).toHaveLength(1)
      if (order.stage === "In Collections")
        expect(
          entriesFor(order.id, ["invoice.collections"]),
          order.id
        ).toHaveLength(1)
    }
    expect(entriesFor("INV-8126", PAYMENT_ACTIONS)[0].summary).toContain(
      "$6,380.00 still open"
    )
  })

  it("locks October at the KPI row's and the revenue chart's figures", () => {
    const october = CHART_MONTHS.indexOf("2026-10")
    const kpi = MONTHS.find(
      (month) =>
        month.month.getFullYear() === 2026 && month.month.getMonth() === 9
    )!
    for (const plan of REVENUE_PLANS)
      expect(lastOf("revenueClose", plan.id)).toBe(REVENUE[plan.id][october])
    expect(lastOf("revenueClose", "netRevenue")).toBe(kpi.netRevenue)
    const lock = EVENTS.find((event) => event.changeKey === "revenueClose")!
    expect(lock.summary).toContain(formatMoney(kpi.netRevenue, "USD"))
  })

  it("pays out the card payments of Nov 1 to 3 in po_4kTz9", () => {
    const cards = ALL_INVOICES.flatMap((invoice) =>
      invoice.payments
        .filter(
          (payment) =>
            payment.method === "card" &&
            payment.day >= "2026-11-01" &&
            payment.day <= "2026-11-03"
        )
        .map((payment) => ({
          invoice: `INV-${invoice.number}`,
          amount: payment.amount,
        }))
    )
    const total = cards.reduce((sum, payment) => sum + payment.amount, 0)
    const code = CHANGES.payoutMatch.code
    expect(cards).toHaveLength(3)
    expect(code).toContain(`"amount": ${total.toFixed(2)}`)
    for (const { invoice } of cards) expect(code).toContain(invoice)
    const payout = EVENTS.find((event) => event.changeKey === "payoutMatch")!
    expect(payout.summary).toContain(formatMoney(total, "USD"))
  })

  // Same face, same person: nobody on Margin's team here wears a portrait
  // or a name the Dashboard gives one of its buyers.
  it("shows no Dashboard buyer's face or name on Margin's team", () => {
    const faces = new Set(ORDERS.map((order) => photoOf(order.image)))
    const names = new Set(ORDERS.map((order) => order.customer))
    for (const actor of Object.values(ACTORS)) {
      if (actor.kind !== "human") continue
      expect(names.has(actor.name), actor.name).toBe(false)
      expect(faces.has(photoOf(actor.avatar)), actor.name).toBe(false)
    }
  })

  it("fits runs, payroll, rent and accruals inside the Cash Flow's month", () => {
    const october = CASH_MONTHS.find((month) => month.key === "2026-10")!
    const ukPayroll = lastOf("ukPayroll", "total") * CURRENCIES.GBP.usdRate
    expect(ukPayroll).toBeLessThan(october.outflows.payroll)
    expect(lastOf("rentSchedule", "amount")).toBeLessThanOrEqual(
      october.outflows.office
    )
    // The hosting accrual is James's JE-4129, a journal of its own now.
    const hosting = EVENTS.find(
      (event) => event.journal?.entry === "JE-4129"
    )!.journal!
    expect(hosting.debit).toBe("6120 Hosting")
    expect(lastOf("runRelease", "total") + hosting.amount).toBeLessThanOrEqual(
      october.outflows.vendors
    )
  })
})

// recharts' ResponsiveContainer measures itself with getBoundingClientRect on
// mount, and jsdom lays nothing out, so the volume chart measures 0x0 and
// recharts warns. Only chart containers get a size, as in the Receivables and
// Budgets tests; every test that mounts the log below gets it.
const measure = HTMLElement.prototype.getBoundingClientRect

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return this.classList.contains("recharts-responsive-container")
        ? new DOMRect(0, 0, 647, 248)
        : measure.call(this)
    }
  )
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("Transactions page", () => {
  // The grid's scroll area settles in an effect after mount; the async act
  // lets it, so no state update lands outside a test's await.
  async function renderLog() {
    const user = userEvent.setup()
    await act(async () => {
      render(<AuditLog />)
    })
    return { user }
  }

  // The page header's title and description went on 2026-11-14; the
  // breadcrumb names the page and the route keeps an sr-only h1.
  it("renders the block's regions with Margin's copy", async () => {
    await renderLog()
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument()
    expect(
      screen.queryByText("Every posted entry across accounts")
    ).not.toBeInTheDocument()
    expect(screen.getByText("供应商建档趋势")).toBeVisible()
    expect(screen.getByText("待完善档案")).toBeVisible()
    const grid = screen.getByRole("region", { name: "记录" })
    expect(within(grid).getAllByText("James Whitaker")[0]).toBeVisible()
    expect(within(grid).getAllByText("payment_run.release")[0]).toBeVisible()
  })

  // Mira's Avatar sets `data-[size=sm]:size-6`, which outranks the block's
  // plain `size-5`; the block's size is restated under that variant.
  it("draws an actor's face at the block's 20px", async () => {
    await renderLog()
    const grid = screen.getByRole("region", { name: "记录" })
    const face = within(grid)
      .getAllByText("Marco Bianchi")[0]
      .parentElement?.querySelector("[data-slot=avatar]")
    expect(face?.className).toContain("data-[size=sm]:size-5")
  })

  // Mira's Sheet and TabsList set their size under variants that outrank the
  // block's plain utilities; both are restated under the same variants.
  it("opens an entry in the block's inset sheet", async () => {
    const { user } = await renderLog()
    await user.click(screen.getByRole("button", { name: /open TXN-9f3a21/ }))
    const sheet = await screen.findByRole("dialog")
    expect(sheet.className).toContain("data-[side=right]:inset-y-4")
    expect(sheet.className).toContain(
      "data-[side=right]:w-[min(36rem,calc(100vw-2rem))]"
    )
    expect(within(sheet).getByRole("tablist").className).toContain(
      "group-data-horizontal/tabs:h-auto"
    )
    expect(
      within(sheet).getByText(
        "Released PAY-311 to PayPal: 6 contractor payouts, $11,480.00 in all."
      )
    ).toBeVisible()
  })

  it("draws the display settings' labels one line tall", async () => {
    const { user } = await renderLog()
    await user.click(screen.getByRole("button", { name: "显示设置" }))
    const label = await screen.findByText("密度")
    expect(label.closest("[data-slot=popover-content]")?.className).toContain(
      FIELD_LABEL_LINE
    )
  })

  // 2026-11-16, the developer's requests: 查看全部 and the 供应商建档趋势
  // chips at the Entries header's 28px (the default size, h-7), not the
  // block's sm, 24px.
  it("draws the frame headers' controls at the Entries header buttons' size", async () => {
    await renderLog()
    const heightOf = (control: HTMLElement) =>
      control.className.split(" ").filter((name) => /^h-\d+$/.test(name))
    const settings = screen.getByRole("button", { name: "显示设置" })
    expect(heightOf(settings)).toEqual(["h-7"])
    const review = screen.getByRole("button", { name: /查看全部/ })
    expect(heightOf(review)).toEqual(heightOf(settings))
    const chips = screen.getByRole("group", { name: "图表中的结果分类" })
    expect(within(chips).getAllByRole("button")).toHaveLength(3)
    for (const chip of within(chips).getAllByRole("button"))
      expect(heightOf(chip)).toEqual(heightOf(settings))
  })

  // The outcome chips sit at the chart header's right edge by their own
  // width, so on a slow device they stepped left as the last arrived (sixth
  // stability audit, 2026-11-17).
  it("holds the chart's outcome chips until the last has arrived", async () => {
    await renderLog()
    const chips = screen.getByRole("group", { name: "图表中的结果分类" })
    expect(chips.className).toContain(
      "[&:not(:has(>[data-chips-end]))]:invisible"
    )
    expect(chips.lastElementChild).toHaveAttribute("data-chips-end")
    expect(chips.lastElementChild).toHaveAttribute("hidden")
  })

  // 2026-11-16, the developer's request: the sheet's buttons at the same
  // 28px, the default size and its icon twin, not the block's sm, 24px.
  it("draws the sheet's buttons at the Entries header buttons' size", async () => {
    const { user } = await renderLog()
    const sizeOf = (control: HTMLElement) =>
      control.className.split(" ").filter((name) => /^(h|size)-\d+$/.test(name))
    await user.type(
      screen.getByRole("textbox", { name: "搜索记录" }),
      "TXN-2c50f9"
    )
    await user.click(
      await screen.findByRole("button", { name: /open TXN-2c50f9$/ })
    )
    const sheet = await screen.findByRole("dialog")
    for (const name of [
      "Mark reviewed",
      "Copy link",
      "Edit entry",
      "Record history",
    ])
      expect(sizeOf(within(sheet).getByRole("button", { name }))).toEqual([
        "h-7",
      ])
    for (const name of ["Previous entry", "Next entry", "Close"])
      expect(sizeOf(within(sheet).getByRole("button", { name }))).toEqual([
        "size-7",
      ])

    await user.click(within(sheet).getByRole("button", { name: "Edit entry" }))
    for (const name of ["Save changes", "Cancel"])
      expect(
        sizeOf(await within(sheet).findByRole("button", { name }))
      ).toEqual(["h-7"])
    expect(
      sizeOf(within(sheet).getByRole("button", { name: "Close" }))
    ).toEqual(["size-7"])
  })

  // 2026-11-17, the developer's request ("сделай также и для страницы
  // Transactions как делали на странице Controls ... standard font family и
  // standard font size"): Inter throughout, at the primitives' own sizes.
  // The sheet and its tabs render on demand, so the source is read too.
  it("sets every text in Inter at the standard sizes", async () => {
    const { user } = await renderLog()
    const STRAY =
      '[class*="font-mono"], [class*="text-lg"], [class*="text-base"], [class*="text-[9px]"], [class*="text-[13px]"]'
    expect(document.body.querySelectorAll(STRAY)).toHaveLength(0)

    // The sheet's title at the sheet's own 14px, as the Dashboard's; a
    // fact's ID at its row's 14px; the code blocks' monospace pointed at
    // Inter, 12px.
    await user.click(screen.getByRole("button", { name: /open TXN-9f3a21/ }))
    const sheet = await screen.findByRole("dialog")
    expect(document.body.querySelectorAll(STRAY)).toHaveLength(0)
    const title = sheet.querySelector<HTMLElement>("[data-slot=sheet-title]")!
    expect(title).toHaveTextContent("payment_run.release")
    expect(title.className).not.toMatch(/text-(lg|base)/)
    expect(
      within(sheet).getByText("ses_4QmT8x").closest(".text-sm")
    ).not.toBeNull()
    for (const tab of within(sheet).getAllByRole("tab"))
      expect(tab.className.split(" ")).not.toContain("text-sm")

    await user.click(within(sheet).getByRole("tab", { name: "Changes" }))
    const code = await waitFor(() => {
      const block = sheet.querySelector<HTMLElement>("[data-slot=code-block]")
      expect(block).not.toBeNull()
      return block!
    })
    for (const variable of [
      "[--font-mono:var(--font-sans)]",
      "[--default-mono-font-family:var(--font-sans)]",
      "[--code-block-font-size:var(--text-xs)]",
    ])
      expect(code.className).toContain(variable)

    // And no source file on the page brings them back.
    const dir = "features/transactions/components"
    for (const file of readdirSync(dir).filter(
      (name) => /\.tsx?$/.test(name) && !name.includes(".test.")
    )) {
      const source = readFileSync(`${dir}/${file}`, "utf8")
      expect(source, file).not.toMatch(
        /(?<!-)\bfont-mono\b|\btext-(lg|base)\b|text-\[\d+px\]/
      )
    }
  })
})

// The range and Export sit in the app header at every width (the @actions
// slot renders TransactionsActions there): the block's toggle group and
// Export from lg, a range menu and an icon Export below it. jsdom applies no
// CSS, so both forms show here; the classes say which width shows which.
describe("Transactions header actions", () => {
  const groupIn = (box: HTMLElement) =>
    within(box).getByRole("group", { name: "Time range" })
  const pressedIn = (box: HTMLElement) =>
    within(groupIn(box))
      .getAllByRole("button")
      .filter((button) => button.getAttribute("aria-pressed") === "true")
      .map((button) => button.textContent)
  const rangeMenuIn = (box: HTMLElement) =>
    within(box).getByRole("button", { name: /^Time range, / })

  async function renderWithHeader() {
    const user = userEvent.setup()
    await act(async () => {
      render(
        <>
          <div data-testid="app-header">
            <TransactionsActions />
          </div>
          <div data-testid="page">
            <AuditLog />
          </div>
        </>
      )
    })
    return {
      user,
      header: screen.getByTestId("app-header"),
      page: screen.getByTestId("page"),
    }
  }

  afterEach(() => {
    delete document.documentElement.dataset.demo
  })

  it("opens on the log's week, Export ready, before the log mounts", () => {
    render(
      <div data-testid="app-header">
        <TransactionsActions />
      </div>
    )
    const header = screen.getByTestId("app-header")
    expect(pressedIn(header)).toEqual(["7d"])
    expect(rangeMenuIn(header)).toHaveAccessibleName("Time range, Last 7 days")
    for (const button of within(header).getAllByRole("button", {
      name: "Export",
    }))
      expect(button).toBeEnabled()
  })

  // 2026-11-15, the developer's request: on phones too. The page keeps no
  // controls row, so the chart starts under the app header at every width.
  it("keeps the controls in the app header at every width, none in the page", async () => {
    const { header, page } = await renderWithHeader()
    expect(
      within(page).queryByRole("group", { name: "Time range" })
    ).not.toBeInTheDocument()
    expect(
      within(page).queryByRole("button", { name: "Export" })
    ).not.toBeInTheDocument()
    const log = page.querySelector(".\\@container")
    expect(log?.firstElementChild?.className).toContain("grid")

    // From lg: the block's own toggle group and Export.
    expect(groupIn(header).className).toContain("max-lg:hidden")
    const [full, icon] = within(header).getAllByRole("button", {
      name: "Export",
    })
    expect(full.className).toContain("max-lg:hidden")
    expect(full).toHaveTextContent("Export")
    // Below lg: the range as a menu and Export as its 28px icon.
    expect(rangeMenuIn(header).className).toContain("lg:hidden")
    expect(icon.className.split(" ")).toContain("lg:hidden")
    expect(icon).toHaveTextContent("")
  })

  // The views menu and the display settings sit at the grid header's right
  // edge by their own width, so on a slow device the first stepped left as
  // the second arrived. They show once the marker that ends them is in the
  // document.
  it("holds the grid header's tools until the last has arrived", async () => {
    const { page } = await renderWithHeader()
    const tools = within(page).getByRole("button", {
      name: "显示设置",
    }).parentElement as HTMLElement
    expect(tools.className).toContain(
      "[&:not(:has(>[data-tools-end]))]:invisible"
    )
    expect(tools.lastElementChild).toHaveAttribute("data-tools-end")
    expect(tools.lastElementChild).toHaveAttribute("hidden")

    // The pager's page buttons are placed the same way, in the footer.
    const pager = page.querySelector("[data-slot=data-grid-pagination]")
      ?.parentElement as HTMLElement
    expect(pager.className).toContain(
      "[&:not(:has(>[data-pager-end]))]:invisible"
    )
    expect(pager.lastElementChild).toHaveAttribute("data-pager-end")
    expect(pager.lastElementChild).toHaveAttribute("hidden")
  })

  // The block's centred 1320px column went on 2026-11-14: the log fills the
  // inset at any width.
  it("fills the inset's width, with no column cap", async () => {
    const { page } = await renderWithHeader()
    const log = page.querySelector(".\\@container")
    expect(log?.parentElement?.className).toBe("w-full")
    expect(page.innerHTML).not.toContain("max-w-[1320px]")
  })

  it("drives the log from the header's toggle group", async () => {
    // The demo guard applies a range at once instead of after its wait.
    document.documentElement.dataset.demo = "frozen"
    const { user, header, page } = await renderWithHeader()
    await user.click(
      within(groupIn(header)).getByRole("button", { name: "30d" })
    )
    expect(pressedIn(header)).toEqual(["30d"])
    expect(rangeMenuIn(header)).toHaveAccessibleName("Time range, Last 30 days")
    const grid = within(page).getByRole("region", { name: "记录" })
    expect(
      within(grid).getByText(`${inRange(EVENTS, "30d").length} 条`)
    ).toBeVisible()
  })

  it("drives the log from the phone's range menu", async () => {
    document.documentElement.dataset.demo = "frozen"
    const { user, header, page } = await renderWithHeader()
    await user.click(rangeMenuIn(header))
    await user.click(
      await screen.findByRole("menuitemradio", { name: /Last 24 hours/ })
    )
    expect(rangeMenuIn(header)).toHaveAccessibleName(
      "Time range, Last 24 hours"
    )
    expect(pressedIn(header)).toEqual(["24h"])
    const grid = within(page).getByRole("region", { name: "记录" })
    expect(
      within(grid).getByText(`${inRange(EVENTS, "24h").length} 条`)
    ).toBeVisible()
  })
})

// A person's manual journal is the record the page adds and changes; what a
// service posted, and every payment, invoice and access event, is history.
describe("Entry model", () => {
  const journals = EVENTS.filter((event) => event.journal)
  const accrual: EntryDraft = {
    debit: "6400 Software",
    credit: "2010 Accounts payable",
    amount: 1200,
    entity: "us",
    cluster: "US-OPS",
    memo: "Accrue November's design tool seats.",
  }

  it("numbers every journal once, JE-4129 the highest", () => {
    const numbers = journals.map((event) => event.journal!.entry)
    expect(new Set(numbers).size).toBe(numbers.length)
    expect(highestEntryNumber(EVENTS)).toBe(4129)
  })

  it("holds exactly the seed's journals over the $25,000 sign-off", () => {
    expect(journals.some((event) => event.outcome === "denied")).toBe(true)
    for (const event of journals) {
      const held = event.outcome === "denied"
      expect(needsSignOff(event.journal!.amount, event.environment)).toBe(held)
      if (held) expect(event.reason).toBe(JOURNAL_SIGN_OFF_REASON)
    }
  })

  it("saves an unchanged form back to the same entry", () => {
    const editable = EVENTS.filter(isEditable)
    expect(editable.length).toBeGreaterThan(5)
    for (const event of editable)
      expect(editEntry(event, draftOf(event)), event.id).toEqual(event)
  })

  it("names each field a save refuses, in the form's words", () => {
    expect(refused(blankDraft())).toEqual({
      debit: "Pick the account to debit.",
      credit: "Pick the account to credit.",
      amount: "Enter an amount over 0.",
      memo: "Say what the entry is for.",
    })
    expect(
      refused({
        ...accrual,
        credit: accrual.debit as EntryDraft["credit"],
      })
    ).toEqual({ credit: "Credit an account other than the one debited." })
    expect(refused({ ...accrual, memo: "x".repeat(121) })).toEqual({
      memo: "Keep the memo to 120 characters.",
    })
    expect(refused(accrual)).toEqual({})
  })

  // The schema checks the credit against the debit even while other fields
  // are refused, and measures the memo as it saves, spaces collapsed.
  it("checks the lines together and the memo as it saves", () => {
    expect(
      refused({
        ...accrual,
        credit: accrual.debit as EntryDraft["credit"],
        amount: null,
      })
    ).toEqual({
      credit: "Credit an account other than the one debited.",
      amount: "Enter an amount over 0.",
    })
    expect(refused({ ...accrual, amount: -5 })).toEqual({
      amount: "Enter an amount over 0.",
    })
    expect(refused({ ...accrual, memo: "   " })).toEqual({
      memo: "Say what the entry is for.",
    })
    expect(refused({ ...accrual, memo: `  ${"x ".repeat(60)}   ` })).toEqual({})
    expect(entrySchema.parse({ ...accrual, memo: "  Seats  for Q4 " })).toEqual(
      { ...accrual, memo: "Seats for Q4" }
    )
  })

  it("posts a new entry as Mira, now, and holds it over the line", () => {
    const posted = entryFromDraft(accrual, 4130)
    expect(posted).toMatchObject({
      actorId: "mira",
      at: REFERENCE_DATE,
      outcome: "success",
      summary: accrual.memo,
      journal: { entry: "JE-4130", amount: 1200 },
    })
    expect(EVENTS.some((event) => event.id === posted.id)).toBe(false)
    const uk = { ...accrual, entity: "uk" as const, cluster: "UK-OPS" as const }
    expect(
      entryFromDraft({ ...uk, amount: signOffIn("uk") }, 4131).outcome
    ).toBe("success")
    expect(
      entryFromDraft({ ...uk, amount: signOffIn("uk") + 1 }, 4132)
    ).toMatchObject({ outcome: "denied", reason: JOURNAL_SIGN_OFF_REASON })
  })

  it("reopens a review only when an edit changes the verdict", () => {
    const reviewed = EVENTS.find(
      (event) => isEditable(event) && event.reviewedBy
    )!
    expect(reviewed).toBeDefined()
    const same = editEntry(reviewed, {
      ...draftOf(reviewed),
      memo: "Restated.",
    })
    expect(same.reviewedBy).toBe(reviewed.reviewedBy)
    const flipped = editEntry(reviewed, {
      ...draftOf(reviewed),
      amount: needsSignOff(reviewed.journal!.amount, reviewed.environment)
        ? 100
        : 30_000,
    })
    expect(flipped.outcome).not.toBe(reviewed.outcome)
    expect(flipped.reviewedBy).toBeUndefined()
  })
})

// Add is 新增供应商 in the Entries header over a sheet form; view is the
// block's sheet; edit is its footer's Edit entry and the row menu's.
describe("Entry CRUD", () => {
  async function renderLog() {
    const user = userEvent.setup()
    await act(async () => {
      render(
        <>
          <AuditLog />
          <Toaster />
        </>
      )
    })
    return { user }
  }

  const grid = () => screen.getByRole("region", { name: "记录" })
  const rowButton = (id: string) =>
    within(grid()).queryByRole("button", { name: new RegExp(`open ${id}$`) })

  async function openNewEntry(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("button", { name: "新增供应商" }))
    return screen.findByRole("dialog")
  }

  async function pick(
    user: ReturnType<typeof userEvent.setup>,
    sheet: HTMLElement,
    field: string,
    option: string
  ) {
    await user.click(within(sheet).getByRole("combobox", { name: field }))
    await user.click(await screen.findByRole("option", { name: option }))
  }

  /** Finds JE-4129, James's hosting accrual, by its id. */
  async function findAccrual(user: ReturnType<typeof userEvent.setup>) {
    await user.type(
      screen.getByRole("textbox", { name: "搜索记录" }),
      "TXN-2c50f9"
    )
    return waitFor(() => {
      const button = rowButton("TXN-2c50f9")
      expect(button).not.toBeNull()
      return button!
    })
  }

  it("refuses an empty entry on its first bad field", async () => {
    const { user } = await renderLog()
    const sheet = await openNewEntry(user)
    expect(within(sheet).getByText("New Entry")).toBeVisible()
    expect(within(sheet).getByText("JE-4130")).toBeVisible()

    await user.click(within(sheet).getByRole("button", { name: "Post entry" }))

    expect(within(sheet).getByText("Pick the account to debit.")).toBeVisible()
    expect(within(sheet).getByText("Pick the account to credit.")).toBeVisible()
    expect(within(sheet).getByText("Enter an amount over 0.")).toBeVisible()
    expect(within(sheet).getByText("Say what the entry is for.")).toBeVisible()
    expect(within(sheet).getByRole("combobox", { name: "Debit" })).toHaveFocus()
  })

  // 2026-11-17, standard type in every sheet: the CLI's NumberField sets
  // 14px at every width; its figure takes the Input's, 12px from md.
  it("sets the amount's figure at the Input's size", async () => {
    const { user } = await renderLog()
    const sheet = await openNewEntry(user)
    const amount = within(sheet).getByLabelText("Amount")
    expect(amount.className.split(" ")).toEqual(
      expect.arrayContaining(["tabular-nums", "md:text-xs/relaxed"])
    )
  })

  it("marks each refused field, posts nothing, and clears a mark once fixed", async () => {
    const { user } = await renderLog()
    const sheet = await openNewEntry(user)
    const debit = within(sheet).getByRole("combobox", { name: "Debit" })
    const credit = within(sheet).getByRole("combobox", { name: "Credit" })
    const amount = within(sheet).getByLabelText("Amount")
    const memo = within(sheet).getByLabelText("What it is for")
    const entity = within(sheet).getByRole("combobox", { name: "Entity" })

    // Nothing is marked before a save is tried.
    expect(within(sheet).queryByRole("alert")).toBeNull()
    expectAccepted(debit)

    await user.click(within(sheet).getByRole("button", { name: "Post entry" }))

    expectRefused(debit, "Pick the account to debit.")
    expectRefused(credit, "Pick the account to credit.")
    expectRefused(amount, "Enter an amount over 0.")
    expectRefused(memo, "Say what the entry is for.")
    expectAccepted(entity)
    // The sheet stays on the form and the log gains no entry. (Sonner replays
    // a live toast into the next test's Toaster, so toasts prove nothing.)
    expect(within(sheet).getByText("New Entry")).toBeVisible()
    // A new entry's id comes from its number alone.
    const posted = entryFromDraft(
      {
        ...blankDraft(),
        debit: "6400 Software",
        credit: "2010 Accounts payable",
        amount: 1,
      },
      4130
    )
    expect(rowButton(posted.id)).toBeNull()

    // Each change checks its field again: the mark goes as the value fixes it.
    await pick(user, sheet, "Debit", "6400 Software")
    expectAccepted(debit)
    expect(within(sheet).queryByText("Pick the account to debit.")).toBeNull()
    await user.type(amount, "1200")
    await waitFor(() => expectAccepted(amount))
    expect(within(sheet).queryByText("Enter an amount over 0.")).toBeNull()
    expect(
      within(sheet).getByText(
        "Over $25,000 waits for the Controller's sign-off."
      )
    ).toBeVisible()
    await user.type(memo, "Accrue November's design tool seats.")
    expectAccepted(memo)
    expectRefused(credit, "Pick the account to credit.")
  })

  it("refuses a credit to the debited account until the debit changes", async () => {
    const { user } = await renderLog()
    const sheet = await openNewEntry(user)
    await pick(user, sheet, "Debit", "6400 Software")
    await pick(user, sheet, "Credit", "6400 Software")
    await user.type(within(sheet).getByLabelText("Amount"), "1200")
    await user.type(
      within(sheet).getByLabelText("What it is for"),
      "Accrue November's design tool seats."
    )

    await user.click(within(sheet).getByRole("button", { name: "Post entry" }))

    const credit = within(sheet).getByRole("combobox", { name: "Credit" })
    expectRefused(credit, "Credit an account other than the one debited.")
    expect(credit).toHaveFocus()
    expect(within(sheet).getByText("New Entry")).toBeVisible()

    // A new debit checks the credit again.
    await pick(user, sheet, "Debit", "6200 Contractors")
    await waitFor(() => expectAccepted(credit))
    expect(
      within(sheet).queryByText("Credit an account other than the one debited.")
    ).toBeNull()
  })

  it("refuses a memo over 120 characters, focus on the memo", async () => {
    const { user } = await renderLog()
    const sheet = await openNewEntry(user)
    await pick(user, sheet, "Debit", "6400 Software")
    await pick(user, sheet, "Credit", "2010 Accounts payable")
    await user.type(within(sheet).getByLabelText("Amount"), "1200")
    const memo = within(sheet).getByLabelText("What it is for")
    await user.click(memo)
    await user.paste("x".repeat(121))
    await user.click(within(sheet).getByRole("button", { name: "Post entry" }))

    expectRefused(memo, "Keep the memo to 120 characters.")
    expect(memo).toHaveFocus()

    await user.type(memo, "{Backspace}")
    expectAccepted(memo)
    expect(
      within(sheet).getByText("The entry's summary in the log.")
    ).toBeVisible()
  })

  it("keeps an entry as it was when an edit is refused", async () => {
    const { user } = await renderLog()
    await user.click(await findAccrual(user))
    const sheet = await screen.findByRole("dialog")
    await user.click(within(sheet).getByRole("button", { name: "Edit entry" }))
    const amount = await within(sheet).findByLabelText("Amount")

    await user.clear(amount)
    await user.click(
      within(sheet).getByRole("button", { name: "Save changes" })
    )

    expectRefused(amount, "Enter an amount over 0.")
    expect(amount).toHaveFocus()
    expect(within(sheet).getByText("Edit Entry")).toBeVisible()

    // Cancelled and opened again, the form reads the journal as posted.
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }))
    await user.click(
      await within(sheet).findByRole("button", { name: "Edit entry" })
    )
    expect(await within(sheet).findByLabelText("Amount")).toHaveValue(
      "$8,640.00"
    )
  })

  it("posts JE-4130 at the top of the log, and Undo takes it out", async () => {
    const { user } = await renderLog()
    const sheet = await openNewEntry(user)
    await pick(user, sheet, "Debit", "6400 Software")
    await pick(user, sheet, "Credit", "2010 Accounts payable")
    await user.type(within(sheet).getByLabelText("Amount"), "1200")
    await user.type(
      within(sheet).getByLabelText("What it is for"),
      "Accrue November's design tool seats."
    )

    await user.click(within(sheet).getByRole("button", { name: "Post entry" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(await screen.findByText("Entry posted")).toBeInTheDocument()
    const line = "JE-4130, $1,200.00 to 6400 Software"
    expect(screen.getByText(line)).toBeInTheDocument()
    const id = entryFromDraft(
      {
        debit: "6400 Software",
        credit: "2010 Accounts payable",
        amount: 1200,
        entity: "us",
        cluster: "US-OPS",
        memo: "Accrue November's design tool seats.",
      },
      4130
    ).id
    const row = rowButton(id)!.closest<HTMLElement>("tr")!
    expect(within(row).getByText("Mira Stone")).toBeVisible()
    expect(within(row).getByText("6400 Software")).toBeVisible()

    const toast = screen
      .getByText(line)
      .closest<HTMLElement>("[data-sonner-toast]")!
    await user.click(within(toast).getByRole("button", { name: "Undo" }))
    await waitFor(() => expect(rowButton(id)).toBeNull())
  })

  it("holds a new entry over the sign-off line", async () => {
    const { user } = await renderLog()
    const sheet = await openNewEntry(user)
    await pick(user, sheet, "Debit", "6200 Contractors")
    await pick(user, sheet, "Credit", "2010 Accounts payable")
    await user.type(within(sheet).getByLabelText("Amount"), "30000")
    await user.type(
      within(sheet).getByLabelText("What it is for"),
      "Accrue the Q4 design retainer."
    )
    await user.click(within(sheet).getByRole("button", { name: "Post entry" }))
    expect(
      await screen.findByText("Entry held for sign-off")
    ).toBeInTheDocument()
  })

  it("puts focus back on 新增供应商 when the form is cancelled", async () => {
    const { user } = await renderLog()
    const sheet = await openNewEntry(user)
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "新增供应商" })).toHaveFocus()
    )
  })

  it("views an entry and edits it from the view, back to the view", async () => {
    const { user } = await renderLog()
    await user.click(await findAccrual(user))
    const sheet = await screen.findByRole("dialog")

    await user.click(within(sheet).getByRole("button", { name: "Edit entry" }))
    expect(await within(sheet).findByText("Edit Entry")).toBeVisible()
    expect(within(sheet).getByRole("combobox", { name: "Debit" })).toHaveFocus()
    expect(within(sheet).getByLabelText("Amount")).toHaveValue("$8,640.00")

    const amount = within(sheet).getByLabelText("Amount")
    await user.clear(amount)
    await user.type(amount, "9120")
    await user.click(
      within(sheet).getByRole("button", { name: "Save changes" })
    )

    expect(await screen.findByText("Entry updated")).toBeInTheDocument()
    expect(
      screen.getByText("JE-4129, $9,120.00 to 6120 Hosting")
    ).toBeInTheDocument()
    expect(within(sheet).queryByText("Edit Entry")).toBeNull()
    await waitFor(() =>
      expect(
        within(sheet).getByRole("button", { name: "Edit entry" })
      ).toHaveFocus()
    )
  })

  it("edits from the row menu, and only a person's journal", async () => {
    const { user } = await renderLog()
    await findAccrual(user)
    await user.click(
      within(grid()).getByRole("button", { name: "Actions for TXN-2c50f9" })
    )
    await user.click(
      await screen.findByRole("menuitem", { name: "Edit entry" })
    )
    const sheet = await screen.findByRole("dialog")
    expect(within(sheet).getByText("Edit Entry")).toBeVisible()
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }))
    expect(
      await within(sheet).findByRole("button", { name: "Edit entry" })
    ).toBeVisible()
  })

  it("offers no edit on a service's run", async () => {
    const { user } = await renderLog()
    await user.click(screen.getByRole("button", { name: /open TXN-9f3a21/ }))
    const sheet = await screen.findByRole("dialog")
    expect(
      within(sheet).queryByRole("button", { name: "Edit entry" })
    ).toBeNull()
  })
})

// Save current view names the filters it keeps; the views menu lists the
// names already taken.
describe("Save View", () => {
  function renderDialog() {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(
      <SaveViewDialog
        formKey={1}
        open
        onOpenChange={() => {}}
        takenNames={["全部", "US blocks this week"]}
        returnFocus={{ current: null }}
        onSave={onSave}
      />
    )
    const dialog = screen.getByRole("dialog", { name: "Save View" })
    return {
      user,
      onSave,
      dialog,
      name: within(dialog).getByLabelText("Name"),
      save: within(dialog).getByRole("button", { name: "Save View" }),
    }
  }

  it("refuses a blank name, focus on it, and saves nothing", async () => {
    const { user, onSave, name, save } = renderDialog()
    expectAccepted(name)

    await user.click(save)

    expectRefused(name, "Give the view a name.")
    expect(name).toHaveFocus()
    expect(onSave).not.toHaveBeenCalled()
  })

  it("follows each change with the rule it breaks, then saves it trimmed", async () => {
    const { user, onSave, name, save } = renderDialog()
    await user.type(name, "x".repeat(33))
    await user.click(save)
    expectRefused(name, "Keep the name to 32 characters.")

    await user.clear(name)
    await user.type(name, "us blocks THIS week")
    expectRefused(name, "A view with this name already exists.")
    expect(onSave).not.toHaveBeenCalled()

    await user.clear(name)
    await user.type(name, "  Weekend runs  ")
    expectAccepted(name)
    await user.click(save)
    expect(onSave).toHaveBeenCalledExactlyOnceWith("Weekend runs")
  })
})

// 2026-11-16: the header's notification feed asks Mira to be the second
// approver Marco's role grant waits for; Review opens it here
// (components/app-shell/open-requests.ts).
describe("Transactions: an entry a notification names", () => {
  it("opens Marco's blocked role grant", async () => {
    requestOpen("entry", "TXN-8c21d7")
    await act(async () => {
      render(<AuditLog />)
    })
    const sheet = await screen.findByRole("dialog")
    expect(within(sheet).getByText("TXN-8c21d7")).toBeVisible()
    expect(
      within(sheet).getAllByText(/second approver from Finance/).length
    ).toBeGreaterThan(0)
  })
})
