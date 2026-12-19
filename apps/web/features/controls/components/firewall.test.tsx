import { readdirSync, readFileSync } from "node:fs"

import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Toaster } from "sonner"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { VENDORS } from "@/features/budgets/components/data"
import {
  MONTHS as CASH_MONTHS,
  RESERVE_FLOOR,
} from "@/features/cash-flow/components/data"
import { ORDERS } from "@/features/dashboard/components/data"
import {
  monthFigures,
  REFERENCE_MONTH,
} from "@/features/dashboard/components/kpi/data"
import { MAX_REPORT_DATE } from "@/features/dashboard/components/report-range"
import { BOOKED_THROUGH } from "@/features/dashboard/components/revenue/data"
import { SUMMARY } from "@/features/dashboard/components/summary/data"
import {
  ACTORS,
  CHANGES,
  EVENTS,
  REFERENCE_DATE,
} from "@/features/transactions/components/data"

import {
  CASH_ABOVE_RESERVE,
  CONTRACTOR_RUN,
  HOLD_OVER,
  MONTHLY_RENT,
  PAYEES,
  payeeName,
  PAYROLL_FUNDING,
  PEOPLE,
  RATE_LIMIT,
  REFERENCE_MS,
  REQUEST_TEMPLATES,
  SEED_ENTRIES,
  SEED_PROTECTIONS,
  SEED_REQUEST_COUNT,
  SEED_RULES,
  STRIPE_PAYOUT,
  TRAFFIC,
  type Verdict,
} from "./data"
import { Firewall } from "./firewall"
import { CODE_DENSITY, HEADER_ROW } from "./sheet-parts"
import {
  expressionOf,
  inRange,
  judge,
  sampleRequest,
  type EngineState,
  type FirewallRequest,
} from "./firewall-engine"
import { ControlsActions } from "./header-actions"
import { FIELD_LABEL_LINE } from "./sheet-parts"

const SEED: EngineState = {
  rules: SEED_RULES,
  entries: SEED_ENTRIES,
  protections: SEED_PROTECTIONS,
}

/** The seeded half hour, judged as the page judges it. */
const SEEDED = Array.from({ length: SEED_REQUEST_COUNT }, (_, seq) => {
  const request = sampleRequest(seq)
  return { request, judgement: judge(request, SEED) }
})

const countOf = (verdict: Verdict) =>
  SEEDED.filter((item) => item.judgement.verdict === verdict).length

/** One action, every field a team member's ordinary payment release. */
const action = (patch: Partial<FirewallRequest>): FirewallRequest => ({
  id: "test",
  seq: -1,
  at: REFERENCE_MS,
  ip: "203.0.113.24",
  country: "US",
  asn: 64501,
  method: "PAY",
  path: "payment_run.release",
  service: "US Inc",
  userAgent: "Margin Web/4.12 (Chrome 141; macOS)",
  botScore: 90,
  rate: 12_000,
  payee: "VND-1004",
  lists: [],
  threats: [],
  ...patch,
})

describe("Controls data", () => {
  // The block's tones stay; the weights keep what the controls refuse the
  // smallest share of what they act on. The log lists only what they acted
  // on, so the 40 that passed are not in it.
  it("keeps red the exception: 40 allowed, 36 held, 21 blocked, 9 logged", () => {
    expect(countOf("allowed")).toBe(40)
    expect(countOf("challenged")).toBe(36)
    expect(countOf("blocked")).toBe(21)
    expect(countOf("logged")).toBe(9)
    expect(countOf("passed")).toBe(44)
    expect(countOf("blocked")).toBeLessThan(countOf("challenged"))
    expect(countOf("blocked") / (SEED_REQUEST_COUNT - countOf("passed"))).toBe(
      21 / 106
    )
  })

  it("meets every rule that is on, both lists and each safeguard", () => {
    const met = new Set(
      SEEDED.flatMap((item) =>
        item.judgement.trace
          .filter(
            (step) => step.outcome === "match" || step.outcome === "logged"
          )
          .map((step) => step.key)
      )
    )
    for (const rule of SEED_RULES.filter((item) => item.enabled)) {
      expect(met, rule.name).toContain(rule.id)
    }
    for (const key of ["allowlist", "blocklist", "rateLimit", "waf", "bots"]) {
      expect(met, key).toContain(key)
    }
    // Lockdown is off, and the two rules that are off meet nothing.
    expect(met).not.toContain("attackMode")
    expect(met).not.toContain("CTL-1011")
    expect(met).not.toContain("CTL-1012")
  })

  it("runs on Margin's demo clock, the one Transactions reads", () => {
    expect(REFERENCE_MS).toBe(Date.parse(REFERENCE_DATE))
    expect(new Date(REFERENCE_MS).toISOString()).toBe(
      "2026-11-04T14:20:00.000Z"
    )
  })

  it("names the team as Transactions does", () => {
    for (const person of PEOPLE) {
      const actor = ACTORS[person.id]
      expect(actor.kind, person.id).toBe("human")
      expect(person.name).toBe(actor.name)
      expect(person.role).toBe(actor.role)
      expect(person.avatar).toBe(
        actor.kind === "human" ? actor.avatar : undefined
      )
    }
  })

  // The block's IP lists are payee lists here: an entry names a payee from
  // the vendor record, and a payee sits on one list at most.
  it("lists payees, ten blocked and six trusted, each once", () => {
    const ids = new Set(PAYEES.map((payee) => payee.id))
    expect(ids.size).toBe(PAYEES.length)
    for (const entry of SEED_ENTRIES) {
      expect(ids, entry.id).toContain(entry.payee)
    }
    expect(new Set(SEED_ENTRIES.map((entry) => entry.payee)).size).toBe(
      SEED_ENTRIES.length
    )
    const on = (list: string) =>
      SEED_ENTRIES.filter((entry) => entry.list === list).length
    expect(on("blocklist")).toBe(10)
    expect(on("allowlist")).toBe(6)
  })

  // The vendors Budgets pays are payees here under the same names, and a
  // vendor a project is paying is not one the controls refuse.
  it("names Budgets' vendors as Budgets does, none of them blocked", () => {
    const names = PAYEES.map((payee) => payee.name)
    const blocked = SEED_ENTRIES.filter((entry) => entry.list === "blocklist")
    for (const vendor of Object.values(VENDORS)) {
      if (vendor.id === "inhouse") continue
      expect(names, vendor.id).toContain(vendor.name)
      expect(
        blocked.map((entry) => payeeName(entry.payee)),
        vendor.id
      ).not.toContain(vendor.name)
    }
  })

  it("refuses a payment to a blocked payee, wherever it comes from", () => {
    for (const ip of ["203.0.113.24", "198.51.100.20"]) {
      const refused = judge(action({ ip, payee: "VND-2041" }), SEED)
      expect(refused.verdict, ip).toBe("blocked")
      expect(refused.matched, ip).toMatchObject({
        kind: "list",
        label: "Blocklist",
        payee: "VND-2041",
      })
      expect(
        refused.trace.find((step) => step.key === "blocklist")?.detail
      ).toBe("Marlow Supply, Bank details changed twice in a week")
    }
  })

  // A trusted payee skips every later check: a payroll funding, $1,000 over
  // the $25,000 hold, goes out, where the same sum to a vendor waits.
  it("lets a trusted payee past the hold a vendor waits at", () => {
    expect(PAYROLL_FUNDING).toBeGreaterThan(HOLD_OVER)
    const payroll = judge(
      action({ payee: "VND-1001", rate: PAYROLL_FUNDING }),
      SEED
    )
    expect(payroll.verdict).toBe("allowed")
    expect(payroll.matched?.label).toBe("Trusted List")
    expect(payeeName("VND-1001")).toBe("Brightline Payroll")
    expect(judge(action({ rate: PAYROLL_FUNDING }), SEED).verdict).toBe(
      "challenged"
    )
  })

  it("checks the lists by payee, so an action that pays no one meets neither", () => {
    const journal = judge(
      action({ method: "POST", path: "journal.post", payee: null, rate: 0 }),
      SEED
    )
    expect(journal.verdict).toBe("passed")
    expect(
      journal.trace
        .filter((step) => step.stage === "lists")
        .map((step) => step.outcome)
    ).toEqual(["noMatch", "noMatch"])
  })

  it("refuses a sanctioned payee and holds one banked in a high risk country", () => {
    const sanctioned = judge(
      action({
        path: "payment_run.create",
        payee: "VND-3002",
        lists: ["sanctions"],
      }),
      SEED
    )
    expect(sanctioned.verdict).toBe("blocked")
    expect(sanctioned.matched?.label).toBe("Block sanctioned payees")
    expect(expressionOf(SEED_RULES[4].query)).toBe("payee.list in {sanctions}")

    const highRisk = judge(
      action({
        path: "payment_run.create",
        payee: "VND-3020",
        lists: ["highrisk"],
      }),
      SEED
    )
    expect(highRisk.verdict).toBe("challenged")
    expect(highRisk.matched?.label).toBe("Hold high risk payouts")
  })

  // The source address still decides two rules: Stripe's range is the one
  // Transactions gives its service account, and roles change from the office.
  it("keeps the address for Stripe's range and for role changes", () => {
    expect(inRange(ACTORS.stripe.ip, "198.51.100.40/29")).toBe(true)
    expect(expressionOf(SEED_RULES[1].query)).toBe(
      'ip.src in 198.51.100.40/29 and ledger.entity in {"US Inc"}'
    )
    expect(expressionOf(SEED_RULES[6].query)).toBe(
      'action.name starts_with "role." and ip.src not in 198.51.100.16/28'
    )
    const grant = {
      method: "GRANT",
      path: "role.grant",
      payee: null,
      rate: 0,
    } as const
    expect(judge(action({ ...grant, ip: "198.51.100.20" }), SEED).verdict).toBe(
      "passed"
    )
    const outside = judge(action({ ...grant, ip: "203.0.113.101" }), SEED)
    expect(outside.verdict).toBe("blocked")
    expect(outside.matched?.label).toBe("Protect role changes")
  })

  // Transactions refuses a journal over $25,000 without the Controller's
  // sign-off; the same figure holds a payment release here.
  it("holds a release over $25,000 and passes one at it", () => {
    const rule = SEED_RULES.find((item) => item.id === "CTL-1008")
    expect(rule && expressionOf(rule.query)).toBe(
      'action.name eq "payment_run.release" and action.amount gt 25000'
    )
    const held = judge(action({ rate: 25_001 }), SEED)
    expect(held.verdict).toBe("challenged")
    expect(held.matched?.label).toBe("Hold large releases")
    expect(held.status).toBe(202)
    expect(judge(action({ rate: 25_000 }), SEED).verdict).toBe("passed")
  })

  it("refuses a sweep over the amount limit, and a duplicate payment", () => {
    const sweep = judge(
      action({ path: "balance.sweep", rate: RATE_LIMIT + 1 }),
      SEED
    )
    expect(sweep.verdict).toBe("blocked")
    expect(sweep.matched?.label).toBe("Amount limit")
    expect(sweep.status).toBe(403)
    expect(sweep.trace.find((step) => step.key === "rateLimit")?.detail).toBe(
      "$50,001, limit $50,000"
    )
    expect(
      judge(action({ path: "balance.sweep", rate: RATE_LIMIT }), SEED).verdict
    ).toBe("passed")

    const duplicate = judge(
      action({ path: "payment_run.create", threats: ["duplicate"] }),
      SEED
    )
    expect(duplicate.verdict).toBe("blocked")
    expect(duplicate.matched?.label).toBe("Anomaly screening")
  })

  it("adds the day up: 19,283 actions, 6.5% blocked, 5.9% held", () => {
    const sum = (key: "allowed" | "challenged" | "blocked") =>
      TRAFFIC.reduce((total, bucket) => total + bucket[key], 0)
    const total = sum("allowed") + sum("challenged") + sum("blocked")
    expect(TRAFFIC).toHaveLength(24)
    expect(TRAFFIC.at(-1)?.partial).toBe(true)
    expect(total).toBe(19_283)
    expect(sum("blocked")).toBe(1_248)
    expect(sum("challenged")).toBe(1_143)

    // A rule's hits are part of the day's totals, never more than them.
    const hits = (action: string) =>
      SEED_RULES.filter((rule) => rule.action === action).reduce(
        (all, rule) => all + rule.hits24h,
        0
      )
    expect(hits("block")).toBeLessThan(sum("blocked"))
    expect(hits("challenge")).toBeLessThan(sum("challenged"))
    expect(hits("allow")).toBeLessThan(sum("allowed"))
  })

  it("numbers twelve rules CTL-1001 to CTL-1012, ten of them on", () => {
    expect(SEED_RULES.map((rule) => rule.id)).toEqual(
      Array.from({ length: 12 }, (_, index) => `CTL-${1001 + index}`)
    )
    expect(SEED_RULES.filter((rule) => rule.enabled)).toHaveLength(10)
  })
})

// 2026-11-16, the developer's request: the data agrees with the Dashboard's.
// The Dashboard is the reference. Cash Flow and Transactions already stand
// on its figures, so a sum they name is the Dashboard's too.
describe("Controls on the Dashboard's figures", () => {
  const november = monthFigures(REFERENCE_MONTH)
  const october = CASH_MONTHS[CASH_MONTHS.length - 1]
  /** The payments the trusted list lets out, each one sum. */
  const NAMED = new Map([
    ["VND-1001", PAYROLL_FUNDING],
    ["VND-1002", MONTHLY_RENT],
    ["VND-1003", CONTRACTOR_RUN],
  ])
  const letThrough = (verdict: Verdict) =>
    verdict === "passed" || verdict === "allowed"
  const hitsOf = (ruleId: string) =>
    SEEDED.filter((item) =>
      item.judgement.trace.some(
        (step) =>
          step.key === ruleId &&
          (step.outcome === "match" || step.outcome === "logged")
      )
    )

  it("reads the Dashboard's day", () => {
    const day = new Date(REFERENCE_MS).toISOString().slice(0, 10)
    expect(day).toBe(BOOKED_THROUGH)
    expect([
      MAX_REPORT_DATE.getFullYear(),
      MAX_REPORT_DATE.getMonth() + 1,
      MAX_REPORT_DATE.getDate(),
    ]).toEqual([2026, 11, 4])
    expect(REFERENCE_MONTH.getMonth()).toBe(
      new Date(REFERENCE_MS).getUTCMonth()
    )
  })

  it("casts the Dashboard's reviewers under their faces, and no buyer's", () => {
    for (const reviewer of SUMMARY.reviewers) {
      const person = PEOPLE.find((item) => item.name === reviewer.name)
      expect(person, reviewer.name).toBeDefined()
      expect(person?.avatar).toBe(reviewer.avatar)
    }
    const buyers = new Set(ORDERS.map((order) => order.customer))
    const faces = new Set(ORDERS.map((order) => order.image))
    for (const person of PEOPLE) {
      expect(buyers.has(person.name), person.name).toBe(false)
      expect(faces.has(person.avatar ?? ""), person.name).toBe(false)
    }
  })

  // The KPI row has $131,000 going out in November and $2,410,000 on hand.
  it("sets its thresholds inside that month", () => {
    expect(november.burn).toBe(131_000)
    expect(HOLD_OVER).toBe(25_000)
    expect(EVENTS.some((event) => event.reason?.includes("over $25,000"))).toBe(
      true
    )
    expect(RATE_LIMIT).toBe(2 * HOLD_OVER)
    expect(RATE_LIMIT).toBeLessThan(november.burn)
    for (const sum of [
      PAYROLL_FUNDING,
      MONTHLY_RENT,
      CONTRACTOR_RUN,
      STRIPE_PAYOUT,
    ])
      expect(sum).toBeLessThan(RATE_LIMIT)
    expect(CASH_ABOVE_RESERVE).toBe(november.cash - RESERVE_FLOOR)
    expect(CASH_ABOVE_RESERVE).toBe(210_000)
  })

  it("pays what Cash Flow and Transactions say Margin pays", () => {
    expect(october.key).toBe("2026-10")
    // Two fundings a month, inside October's payroll.
    expect(2 * PAYROLL_FUNDING).toBeLessThanOrEqual(october.outflows.payroll)
    expect(MONTHLY_RENT).toBeLessThanOrEqual(october.outflows.office)
    expect(CHANGES.rentSchedule.code).toContain(`amount: ${MONTHLY_RENT}.00`)
    expect(CHANGES.runRelease.code).toContain(`total: ${CONTRACTOR_RUN}.00`)
    expect(CHANGES.payoutMatch.code).toContain(`"amount": ${STRIPE_PAYOUT}.00`)
    const bill = REQUEST_TEMPLATES.find((item) => item.key === "release")
    expect(bill?.rate[1]).toBeLessThan(october.outflows.vendors)
  })

  // The seeded half hour and two hours of the live tail after it. An
  // action is a step, so a payment shows at several, always at its own sum.
  it("lets out only those sums and a vendor bill, however long it runs", () => {
    const bill = REQUEST_TEMPLATES.find((item) => item.key === "release")
    for (let seq = 0; seq < SEED_REQUEST_COUNT + 2_880; seq += 1) {
      const request = sampleRequest(seq)
      if (request.method !== "PAY" || request.rate === 0) continue
      const { verdict } = judge(request, SEED)
      // Nothing asks for more than Margin holds above its reserve, and what
      // asks for more than the limit is refused.
      expect(request.rate, request.path).toBeLessThanOrEqual(CASH_ABOVE_RESERVE)
      if (request.rate > RATE_LIMIT) expect(verdict).toBe("blocked")
      if (!letThrough(verdict)) continue
      const named = request.payee ? NAMED.get(request.payee) : undefined
      if (named) expect(request.rate, request.payee ?? "").toBe(named)
      else if (request.payee === null) expect(request.rate).toBe(STRIPE_PAYOUT)
      else expect(request.rate).toBeLessThanOrEqual(bill?.rate[1] ?? 0)
    }
  })

  // What the page opens on: this fortnight's payroll funding, the
  // contractor run and two vendor bills. Stripe's checks are money in.
  it("opens on a morning's payments, under a third of November's cash out", () => {
    const paid = new Map<string, number>()
    for (const { request, judgement } of SEEDED) {
      if (request.method !== "PAY" || !request.payee) continue
      if (!letThrough(judgement.verdict)) continue
      paid.set(
        NAMED.has(request.payee) ? request.payee : request.id,
        request.rate
      )
    }
    const total = [...paid.values()].reduce((sum, rate) => sum + rate, 0)
    expect(total).toBe(PAYROLL_FUNDING + CONTRACTOR_RUN + 1_646 + 705)
    expect(total).toBeLessThan(november.burn / 3)
  })

  it("counts few hits where a hit is money held", () => {
    const hold = SEED_RULES.find((rule) => rule.id === "CTL-1008")
    expect(hold?.hits24h).toBe(4)
    // At the sign-off sum each, the day's holds are under the month.
    expect((hold?.hits24h ?? 0) * HOLD_OVER).toBeLessThan(november.burn)
    expect(hitsOf("CTL-1008")).toHaveLength(2)
    // Stripe checks the open payout every five minutes.
    expect(SEED_RULES[1].hits24h).toBe(24 * 12)
    // A rule has at least the hits the sampled log shows, and its last hit
    // is no older than the newest of them.
    for (const rule of SEED_RULES.filter((item) => item.enabled)) {
      const hits = hitsOf(rule.id)
      expect(hits.length, rule.id).toBeGreaterThan(0)
      expect(rule.hits24h, rule.id).toBeGreaterThanOrEqual(hits.length)
      expect(rule.lastHitAt, rule.id).toBeGreaterThanOrEqual(
        Math.max(...hits.map((item) => item.request.at))
      )
    }
  })
})

describe("Controls page", () => {
  // The demo clock adds an action every 2.5 seconds; the block's own guard
  // pins it, so a test reads the seeded half hour.
  beforeEach(() => {
    document.documentElement.dataset.demo = "frozen"
  })
  afterEach(() => {
    delete document.documentElement.dataset.demo
  })

  // The grids' scroll areas settle in an effect after mount; the async act
  // lets them, so no state update lands outside a test's await.
  async function renderConsole(withHeader = false) {
    const user = userEvent.setup()
    await act(async () => {
      render(
        <>
          {withHeader ? (
            <div data-testid="app-header">
              <ControlsActions />
            </div>
          ) : null}
          <div data-testid="page">
            <Firewall />
          </div>
          {/* The app layout's, mounted here so a test can read a toast and
              press its Undo. */}
          <Toaster />
        </>
      )
    })
    return { user }
  }

  // The page header's title and description are gone, as on the Dashboard
  // and Transactions; the breadcrumb names the page and the route keeps an
  // sr-only h1.
  it("renders the block's regions with Margin's copy", async () => {
    await renderConsole()
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument()
    expect(screen.queryByText(/firewall/i)).not.toBeInTheDocument()
    for (const title of [
      "Activity",
      "Safeguards",
      "Rules",
      "Decision Log",
      "Payee Lists",
    ]) {
      expect(screen.getByText(title)).toBeVisible()
    }
    // A rule shows in the rules grid and again where it decided an action.
    expect(screen.getAllByText("Hold large releases")[0]).toBeVisible()
    expect(
      screen.getByText("Runs over $25,000 wait for sign-off")
    ).toBeVisible()
    expect(screen.getByText("Over $50,000 in one action")).toBeVisible()
    expect(
      screen.getByText("106 actions the controls acted on, newest first")
    ).toBeVisible()
  })

  // Mira's ItemGroup and Avatar set a gap and a size under variants that
  // outrank the block's plain utilities; both are restated under them.
  it("keeps the safeguards flush and a face at the block's 20px", async () => {
    await renderConsole()
    const group = screen
      .getByText("Anomaly Screening")
      .closest("[data-slot=item-group]")
    expect(group?.className).toContain("has-data-[size=sm]:gap-0")
    const face = document.querySelector("[data-slot=avatar]")
    expect(face?.className).toContain("data-[size=sm]:size-5")
  })

  // 2026-11-17, the developer's request ("переделай icon-tile как на
  // странице Dashboard"): every tile is the Dashboard KPI row's raised one,
  // at the same 32px. (The day before they were the tinted ones.)
  it("draws every icon tile as the Dashboard's KPI tiles", async () => {
    const { user } = await renderConsole()
    const tilesIn = (title: string) => [
      ...(screen
        .getByText(title)
        .closest("[data-slot=frame]")
        ?.querySelectorAll("[data-slot=icon-tile]") ?? []),
    ]
    const safeguards = tilesIn("Safeguards")
    expect(safeguards).toHaveLength(6)
    await user.click(screen.getByRole("tab", { name: /^Managed/ }))
    const managed = tilesIn("Payee Lists")
    expect(managed).toHaveLength(3)
    const lists = screen
      .getByText("Payee Lists")
      .closest("[data-slot=frame]") as HTMLElement
    await user.click(within(lists).getByRole("tab", { name: /^Blocked/ }))
    const entries = tilesIn("Payee Lists")
    expect(entries.length).toBeGreaterThan(0)
    for (const tile of [...safeguards, ...managed, ...entries]) {
      expect(tile).toHaveAttribute("data-variant", "elevated")
      expect(tile).toHaveAttribute("data-size", "sm")
    }
    // An entry's glyph keeps its list's colour on the raised tile.
    expect(entries[0].className).toContain("text-destructive")
    expect(
      screen
        .getByTestId("page")
        .querySelector('[data-slot=icon-tile]:not([data-variant="elevated"])')
    ).toBeNull()
  })

  // 2026-11-17, the developer's request ("весь текст должен быть
  // стандартным ... standard font family и standard font size как сделано у
  // других https://reui.io/templates"): Inter throughout, at the primitives'
  // own sizes. The sheets, dialogs and hover cards render on demand, so
  // their source is read too.
  it("sets every text in Inter at the standard sizes", async () => {
    const { user } = await renderConsole()
    const page = screen.getByTestId("page")
    expect(
      page.querySelectorAll(
        '[class*="font-mono"], [class*="text-lg"], [class*="text-base"], [class*="text-[9px]"], [class*="text-[13px]"]'
      )
    ).toHaveLength(0)

    // Column names as every other grid draws them: 12px, regular, muted.
    const heads = page.querySelectorAll("thead tr")
    expect(heads).toHaveLength(2)
    for (const head of heads) {
      expect(head.className).toContain(HEADER_ROW)
    }
    // Tabs at the primitive's 12px, as the sheets' tabs are.
    for (const tab of screen.getAllByRole("tab")) {
      expect(tab.className.split(" ")).not.toContain("text-sm")
    }

    // A sheet's title at the sheet's own size, as the Dashboard's.
    await user.click(
      screen.getAllByRole("button", { name: /^Open / })[0] as HTMLElement
    )
    const sheet = await screen.findByRole("dialog")
    const title = sheet.querySelector("[data-slot=sheet-title]") as HTMLElement
    expect(title.className).not.toMatch(/text-(lg|base)/)
    expect(sheet.querySelectorAll('[class*="font-mono"]')).toHaveLength(0)

    // Code blocks: the CLI-owned block's monospace pointed at Inter, 12px.
    expect(CODE_DENSITY).toContain("[--font-mono:var(--font-sans)]")
    expect(CODE_DENSITY).toContain(
      "[--default-mono-font-family:var(--font-sans)]"
    )
    expect(CODE_DENSITY).toContain("[--code-block-font-size:var(--text-xs)]")

    // And no source file on the page brings them back.
    const dir = "features/controls/components"
    for (const file of readdirSync(dir).filter(
      (name) => name.endsWith(".tsx") && !name.endsWith(".test.tsx")
    )) {
      const source = readFileSync(`${dir}/${file}`, "utf8")
      expect(source, file).not.toMatch(
        /(?<!-)\bfont-mono\b|\btext-(lg|base)\b|text-\[\d+px\]/
      )
    }
  })

  // On a phone the readout is a column, so its last line sets the panel's
  // height: the key is 16px and a badge 20, and the plot and the frames under
  // it stepped 4px when an hour was touched. A badge there keeps the key's
  // line.
  it("keeps the readout's last line one height when an hour is pinned", async () => {
    const { user } = await renderConsole()
    await user.click(document.getElementById("devops-4-hour-5") as HTMLElement)
    expect(
      screen.getByText("Pinned, Esc to clear").className.split(" ")
    ).toContain("max-sm:-my-0.5")

    // An incident hour shows its note in the same line.
    await user.click(document.getElementById("devops-4-hour-12") as HTMLElement)
    const note = screen
      .getByText("Password spraying on sign-in")
      .closest("[data-slot=badge]")
    expect(note?.className.split(" ")).toContain("max-sm:-my-0.5")
  })

  // The chart takes its height from the safeguards beside it, so the row
  // waits for its last node: a slow device painted the chart before the
  // safeguards had arrived, and its columns and axis moved when they did.
  it("holds the first row until it is whole", async () => {
    await renderConsole()
    const row = screen.getByText("Activity").closest("[class*=grid-cols-3]")
    expect(row?.className).toContain("[&:not(:has(>[data-row-end]))]:invisible")
    expect(row).toContainElement(screen.getByText("Safeguards"))
    const end = row?.lastElementChild
    expect(end).toHaveAttribute("data-row-end")
    expect(end).toHaveAttribute("hidden")
  })

  // A list row is a payee by name; the row's menu and the add form name
  // payees too, and only one not yet listed can be added.
  it("lists payees by name and adds only an unlisted one", async () => {
    const { user } = await renderConsole()
    const lists = screen
      .getByText("Payee Lists")
      .closest("[data-slot=frame]") as HTMLElement
    expect(within(lists).getByText("Marlow Supply")).toBeVisible()
    expect(
      within(lists).getByText("Bank details changed twice in a week")
    ).toBeVisible()
    expect(
      within(lists).getByRole("button", { name: "Actions for Marlow Supply" })
    ).toBeInTheDocument()

    await user.click(within(lists).getByRole("button", { name: "Add" }))
    const payee = await screen.findByRole("combobox", { name: "Payee" })
    // The first payee on neither list, in the record's order.
    expect(payee).toHaveTextContent("Kestrel & Vale")
    expect(payee.closest("[data-slot=popover-content]")?.className).toContain(
      FIELD_LABEL_LINE
    )
  })

  // 2026-11-16, the developer's request ("размеры кнопок в sheet сделай как
  // у всех", and the chart's toggle with them): the block draws a sheet's
  // buttons and the Activity toggle at sm, 24px, beside fields and header
  // buttons of 28px. They are the default size now, the one Export wears.
  it("sizes a sheet's buttons and the chart's toggle as the page's buttons", async () => {
    const { user } = await renderConsole()
    const page = screen.getByTestId("page")
    const tall = (node: Element) => {
      const classes = node.className.split(" ")
      expect(classes).toContain("h-7")
      expect(classes).not.toContain("h-6")
    }
    /** A sheet's own icon buttons: the default size's icon twin. */
    const square = (node: Element) => {
      const classes = node.className.split(" ")
      expect(classes).toContain("size-7")
      expect(classes).not.toContain("size-6")
    }
    /** A sheet's footer is its last child; every button in it is text. */
    const footerOf = (sheet: HTMLElement) =>
      within(sheet.lastElementChild as HTMLElement).getAllByRole("button")
    const closeSheet = async () => {
      await user.keyboard("{Escape}")
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      )
    }

    // The size they are held to: a frame header's own button.
    tall(within(page).getAllByRole("button", { name: "Export" })[0])

    const toggle = within(page).getByRole("group", { name: "Activity shown" })
    expect(toggle).not.toHaveAttribute("data-size", "sm")
    within(toggle).getAllByRole("button").forEach(tall)

    // A rule: its view, the matches' Show in Log, then its form.
    await user.click(
      screen.getByRole("button", { name: "Actions for Hold large releases" })
    )
    await user.click(await screen.findByRole("menuitem", { name: "View" }))
    let sheet = await screen.findByRole("dialog")
    expect(footerOf(sheet).map((button) => button.textContent)).toEqual([
      "Delete",
      "Done",
      "Edit Rule",
    ])
    footerOf(sheet).forEach(tall)
    square(within(sheet).getByRole("button", { name: "Close" }))
    await user.click(within(sheet).getByRole("tab", { name: "Matches" }))
    tall(await within(sheet).findByRole("button", { name: "Show in Log" }))
    await user.click(within(sheet).getByRole("button", { name: "Edit Rule" }))
    await within(sheet).findByRole("textbox", { name: "Name" })
    expect(footerOf(sheet).map((button) => button.textContent)).toEqual([
      "Delete",
      "Cancel",
      "Save Rule",
    ])
    footerOf(sheet).forEach(tall)
    await closeSheet()

    // A list entry: its view, then its form.
    const lists = screen
      .getByText("Payee Lists")
      .closest("[data-slot=frame]") as HTMLElement
    await user.click(
      within(lists).getByRole("button", { name: "View Marlow Supply" })
    )
    sheet = await screen.findByRole("dialog")
    footerOf(sheet).forEach(tall)
    square(within(sheet).getByRole("button", { name: "Close" }))
    tall(within(sheet).getByRole("button", { name: "Show in Log" }))
    await user.click(within(sheet).getByRole("button", { name: "Edit Entry" }))
    await within(sheet).findByRole("textbox", { name: "Note" })
    expect(footerOf(sheet).map((button) => button.textContent)).toEqual([
      "Remove",
      "Cancel",
      "Save Entry",
    ])
    footerOf(sheet).forEach(tall)
    await closeSheet()

    // An action from the log.
    const opener = page.querySelector<HTMLElement>('[id^="devops-4-log-open-"]')
    expect(opener).not.toBeNull()
    await user.click(opener!)
    sheet = await screen.findByRole("dialog")
    expect(footerOf(sheet).map((button) => button.textContent)).toEqual([
      "Block Payee",
      "Trust Payee",
      "Create Rule",
    ])
    footerOf(sheet).forEach(tall)
    for (const name of ["Newer event", "Older event", "Close"])
      square(within(sheet).getByRole("button", { name }))
    await closeSheet()

    // The add form is the entry form's sibling: its two buttons with them.
    await user.click(within(lists).getByRole("button", { name: "Add" }))
    const form = (
      await screen.findByRole("combobox", { name: "Payee" })
    ).closest("[data-slot=popover-content]") as HTMLElement
    tall(within(form).getByRole("button", { name: "Cancel" }))
    tall(within(form).getByRole("button", { name: "Add Entry" }))
  })

  // ItemTitle is a flex row; the block's `line-clamp-none` takes that display
  // away through cn(), which set the name against the number and dropped
  // the filter's glyph under it. `flex` is restated after it.
  it("keeps an entry's name, number and filter glyph on one flex row", async () => {
    await renderConsole()
    const title = within(
      screen
        .getByText("Payee Lists")
        .closest("[data-slot=frame]") as HTMLElement
    )
      .getByRole("button", { name: "View Marlow Supply" })
      .closest("[data-slot=item-title]") as HTMLElement
    const classes = title.className.split(" ")
    expect(classes).toContain("flex")
    expect(classes.indexOf("flex")).toBeGreaterThan(
      classes.indexOf("line-clamp-none")
    )
    expect(classes).toContain("gap-x-2")
  })

  // Mira's Sheet and TabsList set their size under variants that outrank the
  // block's plain utilities, and its FieldLabel a taller line; all three are
  // restated.
  it("opens a rule in the block's inset sheet", async () => {
    const { user } = await renderConsole()
    await user.click(
      screen.getByRole("button", { name: "Edit Hold large releases" })
    )
    const sheet = await screen.findByRole("dialog")
    expect(sheet.className).toContain("data-[side=right]:inset-y-4")
    expect(sheet.className).toContain(
      "data-[side=right]:w-[min(36rem,calc(100vw-2rem))]"
    )
    expect(sheet.className).toContain(FIELD_LABEL_LINE)
    expect(within(sheet).getByRole("tablist").className).toContain(
      "group-data-horizontal/tabs:h-auto"
    )
    expect(
      within(sheet).getByText(
        'action.name eq "payment_run.release" and action.amount gt 25000'
      )
    ).toBeVisible()
  })

  // 2026-11-15, the developer's request ("растяни на весь экран"), as on
  // Transactions: the block's centred 1320px column is gone and the console
  // fills the inset at any width.
  it("fills the inset's width, with no column cap", async () => {
    await renderConsole()
    const page = screen.getByTestId("page")
    const console = page.querySelector(".\\@container\\/firewall")
    expect(console?.parentElement?.className).toBe("w-full")
    expect(page.innerHTML).not.toContain("max-w-[1320px]")
  })

  // The pager's page buttons sit at the footer's right edge by their own
  // width, so on a slow device the first stepped left as the rest arrived.
  // The footer shows once the marker that ends it is in the document.
  it("holds the log's pager until its last button has arrived", async () => {
    await renderConsole()

    const pager = document.querySelector("[data-slot=data-grid-pagination]")
      ?.parentElement as HTMLElement
    expect(pager.className).toContain(
      "[&:not(:has(>[data-pager-end]))]:invisible"
    )
    expect(pager.lastElementChild).toHaveAttribute("data-pager-end")
    expect(pager.lastElementChild).toHaveAttribute("hidden")
  })

  // 2026-11-15, the developer's request: the block's padded frames are
  // dense, as every other page's are, so a panel sits flush in its frame.
  it("draws its five frames dense", async () => {
    await renderConsole()
    const frames = [
      ...screen.getByTestId("page").querySelectorAll("[data-slot=frame]"),
    ]
    expect(frames).toHaveLength(5)
    for (const frame of frames) {
      const classes = frame.className.split(" ")
      expect(classes).toContain("p-0")
      expect(classes).toContain("gap-0")
    }
  })

  // Test Action and New Rule sit in the app header at every width (the
  // @actions slot renders ControlsActions there): the block's own buttons
  // from sm, their icons below it. jsdom applies no CSS, so both forms show
  // here; the classes say which width shows which.
  it("drives the console from the app header", async () => {
    const { user } = await renderConsole(true)
    const header = within(screen.getByTestId("app-header"))

    const [full] = header.getAllByRole("button", { name: "Test Action" })
    await user.click(full)
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText("Test Action")).toBeVisible()
    // The dialog opens on a payment to a blocked payee.
    expect(within(dialog).getByText("by Blocklist")).toBeVisible()
    expect(dialog.className).toContain(FIELD_LABEL_LINE)
  })

  // 2026-11-15, the developer's request, as on Transactions: on phones too.
  // The page keeps no buttons row, so the chart starts under the app header
  // at every width.
  it("keeps the buttons in the app header at every width, none in the page", async () => {
    await renderConsole(true)
    const header = within(screen.getByTestId("app-header"))
    const page = screen.getByTestId("page")
    for (const name of ["Test Action", "New Rule"])
      expect(
        within(page).queryByRole("button", { name })
      ).not.toBeInTheDocument()
    const console = page.querySelector(".\\@container\\/firewall")
    expect(console?.firstElementChild?.className).toContain("grid")

    for (const name of ["Test Action", "New Rule"]) {
      const [full, icon] = header.getAllByRole("button", { name })
      // From sm: the block's own button.
      expect(full.className).toContain("max-sm:hidden")
      expect(full).toHaveTextContent(name)
      // Below sm: its 28px icon, named for a screen reader.
      expect(icon.className.split(" ")).toContain("sm:hidden")
      expect(icon.className.split(" ")).toContain("size-7")
      expect(icon).toHaveTextContent("")
    }
  })

  it("opens a new rule from the phone's icon button", async () => {
    const { user } = await renderConsole(true)
    const header = within(screen.getByTestId("app-header"))
    const [, icon] = header.getAllByRole("button", { name: "New Rule" })
    await user.click(icon)
    const sheet = await screen.findByRole("dialog")
    expect(within(sheet).getByText("New Rule")).toBeVisible()
  })

  // 2026-11-15, the developer's request: the block's status badge is gone
  // from the header, and the page has none in its place.
  it("shows no status badge, in the header or the page", async () => {
    await renderConsole(true)
    expect(screen.queryByText("Enforcing")).not.toBeInTheDocument()
    expect(
      within(screen.getByTestId("app-header")).queryByText("Lockdown")
    ).not.toBeInTheDocument()
    expect(
      screen.getByTestId("app-header").querySelector('[data-slot="badge"]')
    ).toBeNull()
  })

  // 2026-11-16, the developer's request: add, edit, view, as on the plan
  // pages, Receivables and Cash Flow. The block ships a rule's add, edit
  // and delete and an entry's add and remove; a rule's view and an entry's
  // view and edit are added.
  describe("rules and list entries: view, edit, add", () => {
    type User = ReturnType<typeof userEvent.setup>

    /** Sonner keeps earlier tests' toasts, so Undo is pressed in a toast's
     *  own; a rule's toast is its name, which the sheet and the grid show
     *  too, so the toast is the match that sits in one. */
    async function undoToast(user: User, description: string) {
      const toast = await waitFor(() => {
        const found = screen
          .getAllByText(description)
          .map((node) => node.closest<HTMLElement>("[data-sonner-toast]"))
          .find((node) => node !== null)
        if (!found) throw new Error(`No toast reads "${description}"`)
        return found
      })
      await user.click(
        within(toast).getByRole("button", { name: "Undo", hidden: true })
      )
    }

    const listsFrame = () =>
      screen
        .getByText("Payee Lists")
        .closest("[data-slot=frame]") as HTMLElement

    async function viewRule(user: User, name: string) {
      await user.click(
        screen.getByRole("button", { name: `Actions for ${name}` })
      )
      await user.click(await screen.findByRole("menuitem", { name: "View" }))
      return screen.findByRole("dialog")
    }

    async function viewEntry(user: User, name: string) {
      await user.click(
        within(listsFrame()).getByRole("button", { name: `View ${name}` })
      )
      return screen.findByRole("dialog")
    }

    // A rule's name already opens its form, the block's gesture, so the
    // view is the first item of the menu every rule has.
    it("reads a rule from View, first in its row menu", async () => {
      const { user } = await renderConsole()
      await user.click(
        screen.getByRole("button", { name: "Actions for Hold large releases" })
      )
      const items = await screen.findAllByRole("menuitem")
      expect(items.slice(0, 2).map((item) => item.textContent)).toEqual([
        "View",
        "Edit",
      ])
      await user.click(items[0])

      const sheet = await screen.findByRole("dialog")
      expect(
        within(sheet).getByRole("heading", { name: "Hold large releases" })
      ).toBeVisible()
      expect(within(sheet).getByText("CTL-1008")).toBeVisible()
      // What the rule is, when it applies, what then: read, not fields.
      expect(within(sheet).getByText("Enabled")).toBeVisible()
      expect(
        within(sheet).getByText(
          'action.name eq "payment_run.release" and action.amount gt 25000'
        )
      ).toBeVisible()
      expect(
        within(sheet).getByText("Keep the action until approved")
      ).toBeVisible()
      expect(within(sheet).queryByRole("textbox")).toBeNull()
      expect(within(sheet).queryByRole("switch")).toBeNull()
      // Its matches sit beside it, as beside the form.
      expect(within(sheet).getByRole("tab", { name: "Matches" })).toBeVisible()
      for (const name of ["Delete", "Done", "Edit Rule"]) {
        expect(within(sheet).getByRole("button", { name })).toBeVisible()
      }
    })

    it("edits a rule from its view and comes back to it, with Undo", async () => {
      const { user } = await renderConsole()
      const sheet = await viewRule(user, "Hold large releases")
      await user.click(within(sheet).getByRole("button", { name: "Edit Rule" }))

      const name = await within(sheet).findByRole("textbox", { name: "Name" })
      expect(name).toHaveFocus()
      expect(name).toHaveValue("Hold large releases")
      await user.clear(name)
      await user.type(name, "Hold big releases")
      await user.click(within(sheet).getByRole("button", { name: "Save Rule" }))

      // Saved back to the view, the sheet still open, focus on Edit Rule.
      const edit = await within(sheet).findByRole("button", {
        name: "Edit Rule",
      })
      expect(edit).toHaveFocus()
      expect(
        within(sheet).getByRole("heading", { name: "Hold big releases" })
      ).toBeVisible()
      expect(within(sheet).queryByRole("textbox")).toBeNull()
      // The grid behind the sheet reads the new name.
      expect(
        screen.getByRole("button", {
          name: "Edit Hold big releases",
          hidden: true,
        })
      ).toBeInTheDocument()

      await undoToast(user, "Hold big releases")
      expect(
        within(sheet).getByRole("heading", { name: "Hold large releases" })
      ).toBeVisible()
    })

    it("cancels a rule's form back to its view, and Done closes it", async () => {
      const { user } = await renderConsole()
      const sheet = await viewRule(user, "Hold large releases")
      await user.click(within(sheet).getByRole("button", { name: "Edit Rule" }))
      await user.type(
        await within(sheet).findByRole("textbox", { name: "Name" }),
        " twice"
      )
      await user.click(within(sheet).getByRole("button", { name: "Cancel" }))

      expect(
        await within(sheet).findByRole("button", { name: "Edit Rule" })
      ).toHaveFocus()
      expect(
        within(sheet).getByRole("heading", { name: "Hold large releases" })
      ).toBeVisible()

      await user.click(within(sheet).getByRole("button", { name: "Done" }))
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      )
    })

    // The block's own way in is untouched: the name opens the form, and a
    // save from there closes the sheet.
    it("still saves and closes a rule edited from its name", async () => {
      const { user } = await renderConsole()
      await user.click(
        screen.getByRole("button", { name: "Edit Hold large releases" })
      )
      const sheet = await screen.findByRole("dialog")
      await user.type(
        within(sheet).getByRole("textbox", { name: "Name" }),
        " today"
      )
      await user.click(within(sheet).getByRole("button", { name: "Save Rule" }))
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      )
      expect(
        screen.getByRole("button", { name: "Edit Hold large releases today" })
      ).toBeInTheDocument()
    })

    // An entry's name had no gesture, so it opens the view, as a line's
    // name does on the plan pages.
    it("reads a list entry from its name", async () => {
      const { user } = await renderConsole()
      const sheet = await viewEntry(user, "Marlow Supply")

      expect(
        within(sheet).getByRole("heading", { name: "Marlow Supply" })
      ).toBeVisible()
      expect(within(sheet).getByText("VND-2041")).toBeVisible()
      expect(
        within(sheet).getByText("Bank details changed twice in a week")
      ).toBeVisible()
      expect(
        within(sheet).getByText(
          "Every action that pays it is blocked, before any rule"
        )
      ).toBeVisible()
      expect(within(sheet).getByText("Dev Malik")).toBeVisible()
      expect(within(sheet).getByText(/^In the sampled log, /)).toBeVisible()
      expect(within(sheet).queryByRole("textbox")).toBeNull()
      for (const name of ["Remove", "Done", "Edit Entry"]) {
        expect(within(sheet).getByRole("button", { name })).toBeVisible()
      }
    })

    it("edits an entry's note from its view, refusing an empty one", async () => {
      const { user } = await renderConsole()
      const sheet = await viewEntry(user, "Marlow Supply")
      await user.click(
        within(sheet).getByRole("button", { name: "Edit Entry" })
      )

      const note = await within(sheet).findByRole("textbox", { name: "Note" })
      expect(note).toHaveFocus()
      const save = within(sheet).getByRole("button", { name: "Save Entry" })
      // Nothing to save until something changed.
      expect(save).toBeDisabled()

      await user.clear(note)
      await user.click(save)
      expect(within(sheet).getByText("Say why it is listed.")).toBeVisible()
      expect(note).toHaveFocus()

      await user.type(note, "Bank details confirmed by phone")
      await user.click(save)

      expect(
        await within(sheet).findByRole("button", { name: "Edit Entry" })
      ).toHaveFocus()
      expect(
        within(sheet).getByText("Bank details confirmed by phone")
      ).toBeVisible()
      // The row behind the sheet reads the same note.
      expect(
        within(listsFrame()).getByText("Bank details confirmed by phone")
      ).toBeInTheDocument()

      await undoToast(user, "Marlow Supply on the blocklist")
      expect(
        within(listsFrame()).getByText("Bank details changed twice in a week")
      ).toBeInTheDocument()
    })

    // The lists show one tab at a time: an entry saved onto the other list
    // takes the tab with it, and Undo brings both back.
    it("moves an entry to the other list from its form, tab and all", async () => {
      const { user } = await renderConsole()
      const tab = (name: RegExp) =>
        within(listsFrame()).getByRole("tab", { name, hidden: true })
      expect(tab(/^Blocked/)).toHaveAttribute("aria-selected", "true")

      const sheet = await viewEntry(user, "Marlow Supply")
      await user.click(
        within(sheet).getByRole("button", { name: "Edit Entry" })
      )
      await user.click(
        await within(sheet).findByRole("button", { name: "Trusted List" })
      )
      await user.click(
        within(sheet).getByRole("button", { name: "Save Entry" })
      )

      await within(sheet).findByRole("button", { name: "Edit Entry" })
      expect(
        within(sheet).getByText(
          "Every action that pays it is allowed, before any rule"
        )
      ).toBeVisible()
      expect(tab(/^Trusted/)).toHaveAttribute("aria-selected", "true")
      expect(tab(/^Trusted/)).toHaveTextContent("7")
      expect(
        within(listsFrame()).getByRole("button", {
          name: "View Marlow Supply",
          hidden: true,
        })
      ).toBeInTheDocument()

      await undoToast(user, "Marlow Supply moved to the trusted list")
      expect(tab(/^Blocked/)).toHaveAttribute("aria-selected", "true")
      expect(tab(/^Blocked/)).toHaveTextContent("10")
    })

    it("opens an entry's form from its menu, and saves and closes", async () => {
      const { user } = await renderConsole()
      await user.click(
        within(listsFrame()).getByRole("button", {
          name: "Actions for Marlow Supply",
        })
      )
      const items = await screen.findAllByRole("menuitem")
      expect(items.slice(0, 2).map((item) => item.textContent)).toEqual([
        "View",
        "Edit",
      ])
      await user.click(items[1])

      const sheet = await screen.findByRole("dialog")
      const note = within(sheet).getByRole("textbox", { name: "Note" })
      expect(note).toHaveValue("Bank details changed twice in a week")
      await user.type(note, ", again")
      await user.click(
        within(sheet).getByRole("button", { name: "Save Entry" })
      )
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      )
      expect(
        within(listsFrame()).getByText(
          "Bank details changed twice in a week, again"
        )
      ).toBeVisible()
    })

    it("removes an entry from under its view, after the block's confirm", async () => {
      const { user } = await renderConsole()
      const sheet = await viewEntry(user, "Marlow Supply")
      await user.click(within(sheet).getByRole("button", { name: "Remove" }))

      const confirm = await screen.findByRole("alertdialog")
      expect(within(confirm).getByText("Marlow Supply")).toBeVisible()
      await user.click(
        within(confirm).getByRole("button", { name: "Remove Entry" })
      )

      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      )
      expect(
        within(listsFrame()).queryByRole("button", {
          name: "View Marlow Supply",
        })
      ).not.toBeInTheDocument()

      await undoToast(user, "Marlow Supply left the blocklist")
      expect(
        within(listsFrame()).getByRole("button", { name: "View Marlow Supply" })
      ).toBeInTheDocument()
    })
  })

  // The developer's request (2026-11-16): every form validated on the
  // client, shadcn's way: React Hook Form with a Zod schema, the Field
  // marked data-invalid, the control aria-invalid, a FieldError under it,
  // and focus on the first field refused.
  describe("form validation", () => {
    const fieldOf = (control: HTMLElement) =>
      control.closest("[data-slot=field]") as HTMLElement

    /** A refused control: marked, its Field marked, its message shown. */
    function expectRefused(control: HTMLElement, message: string) {
      expect(control).toHaveAttribute("aria-invalid", "true")
      expect(fieldOf(control)).toHaveAttribute("data-invalid", "true")
      expect(within(fieldOf(control)).getByRole("alert")).toHaveTextContent(
        message
      )
    }

    function expectAccepted(control: HTMLElement) {
      expect(control).toHaveAttribute("aria-invalid", "false")
      expect(within(fieldOf(control)).queryByRole("alert")).toBeNull()
    }

    const lists = () =>
      screen
        .getByText("Payee Lists")
        .closest("[data-slot=frame]") as HTMLElement

    it("refuses a new rule with no name and no condition, then accepts one", async () => {
      const { user } = await renderConsole(true)
      const [newRule] = within(screen.getByTestId("app-header")).getAllByRole(
        "button",
        { name: "New Rule" }
      )
      const rules = () =>
        screen.getAllByRole("button", { name: /^Edit /, hidden: true }).length
      const before = rules()
      await user.click(newRule)
      const sheet = await screen.findByRole("dialog")
      const name = within(sheet).getByRole("textbox", { name: "Name" })
      await waitFor(() => expect(name).toHaveFocus())

      await user.click(
        within(sheet).getByRole("button", { name: "Create Rule" })
      )
      expectRefused(name, "Name the rule.")
      expect(name).toHaveFocus()
      const conditions = within(sheet)
        .getByText("When")
        .closest("fieldset") as HTMLElement
      expect(conditions).toHaveAttribute("data-invalid", "true")
      expect(within(conditions).getByRole("alert")).toHaveTextContent(
        "Add at least one complete condition."
      )
      expect(screen.getByRole("dialog")).toBe(sheet)

      // Re-checked as typed once refused: a name clears its message.
      await user.type(name, "Hold weekend sweeps")
      expectAccepted(name)
      expect(within(conditions).getByRole("alert")).toBeInTheDocument()

      // Still refused: nothing was created.
      await user.click(
        within(sheet).getByRole("button", { name: "Create Rule" })
      )
      expect(screen.getByRole("dialog")).toBe(sheet)
      expect(rules()).toBe(before)
    })

    it("refuses a rule name over 60 characters", async () => {
      const { user } = await renderConsole()
      await user.click(
        screen.getByRole("button", { name: "Edit Hold large releases" })
      )
      const sheet = await screen.findByRole("dialog")
      const name = within(sheet).getByRole("textbox", { name: "Name" })
      await user.type(name, " ".concat("x".repeat(60)))
      await user.click(within(sheet).getByRole("button", { name: "Save Rule" }))
      expectRefused(name, "Keep the name under 60 characters.")
      expect(name).toHaveFocus()
      expect(
        screen.getByRole("button", {
          name: "Edit Hold large releases",
          hidden: true,
        })
      ).toBeInTheDocument()
    })

    it("refuses an entry's note over 120 characters, and the message goes once fixed", async () => {
      const { user } = await renderConsole()
      await user.click(
        within(lists()).getByRole("button", { name: "View Marlow Supply" })
      )
      const sheet = await screen.findByRole("dialog")
      await user.click(
        within(sheet).getByRole("button", { name: "Edit Entry" })
      )
      const note = await within(sheet).findByRole("textbox", { name: "Note" })

      await user.type(note, " ".concat("y".repeat(120)))
      await user.click(
        within(sheet).getByRole("button", { name: "Save Entry" })
      )
      expectRefused(note, "Keep the note under 120 characters.")
      expect(note).toHaveFocus()

      await user.clear(note)
      expectRefused(note, "Say why it is listed.")
      await user.type(note, "Verified by phone")
      expectAccepted(note)
      expect(
        within(lists()).getByText("Bank details changed twice in a week")
      ).toBeInTheDocument()
    })

    it("refuses a note over 120 characters in the add form, adding nothing", async () => {
      const { user } = await renderConsole()
      const blocked = () =>
        within(lists()).getAllByRole("button", { name: /^View / }).length
      const before = blocked()
      await user.click(within(lists()).getByRole("button", { name: "Add" }))
      const note = await screen.findByRole("textbox", { name: "Note" })
      const form = note.closest("form") as HTMLElement
      expect(form).toHaveAttribute("novalidate")

      await user.type(note, "z".repeat(121))
      await user.click(within(form).getByRole("button", { name: "Add Entry" }))
      expectRefused(note, "Keep the note under 120 characters.")
      expect(note).toHaveFocus()
      expect(blocked()).toBe(before)

      // A blank note is allowed here: the console fills it in.
      await user.clear(note)
      expectAccepted(note)
      await user.click(within(form).getByRole("button", { name: "Add Entry" }))
      await waitFor(() => expect(blocked()).toBe(before + 1))
      expect(
        within(lists()).getByText("Added from the console")
      ).toBeInTheDocument()
    })

    it("checks Test Action as it is typed and holds the verdict until it is valid", async () => {
      const { user } = await renderConsole(true)
      const [test] = within(screen.getByTestId("app-header")).getAllByRole(
        "button",
        { name: "Test Action" }
      )
      await user.click(test)
      const dialog = await screen.findByRole("dialog")
      const result = within(dialog).getByRole("region", { name: "Result" })
      expect(within(result).getByText("by Blocklist")).toBeInTheDocument()

      const ip = within(dialog).getByRole("textbox", { name: "Source IP" })
      await user.clear(ip)
      await user.type(ip, "203.0.113.0/24")
      expectRefused(ip, "Test one address, not a range.")
      expect(
        within(result).getByText("Enter a valid address to test.")
      ).toBeInTheDocument()
      await user.clear(ip)
      await user.type(ip, "203.0.113.999")
      expectRefused(ip, "Enter an IPv4 address, as in 203.0.113.7.")
      await user.clear(ip)
      await user.type(ip, "203.0.113.7")
      expectAccepted(ip)

      const score = within(dialog).getByRole("spinbutton", {
        name: "Trust score",
      })
      await user.clear(score)
      await user.type(score, "150")
      expectRefused(score, "Enter a trust score from 1 to 99.")
      expect(
        within(result).getByText("Correct the marked fields to test.")
      ).toBeInTheDocument()

      const amount = within(dialog).getByRole("spinbutton", {
        name: "Amount, USD",
      })
      await user.clear(amount)
      await user.type(amount, "2000001")
      expectRefused(amount, "Enter an amount from $0 to $2,000,000.")

      const action = within(dialog).getByRole("textbox", { name: "Action" })
      await user.clear(action)
      expectRefused(action, "Enter the action, as in payment_run.release.")

      // Create Rule drafts nothing while a field is refused, and points at
      // the first one.
      await user.click(
        within(dialog).getByRole("button", { name: "Create Rule" })
      )
      expect(screen.getByRole("dialog")).toBe(dialog)
      await waitFor(() => expect(action).toHaveFocus())

      await user.type(action, "payment_run.release")
      await user.clear(score)
      await user.type(score, "95")
      await user.clear(amount)
      await user.type(amount, "2400")
      for (const control of [ip, score, amount, action]) expectAccepted(control)
      expect(within(result).getByText("by Blocklist")).toBeInTheDocument()
    })
  })
})
