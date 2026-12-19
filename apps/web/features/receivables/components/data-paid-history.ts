import {
  CUSTOMER_IDS,
  type CustomerId,
  type Invoice,
  type PaymentMethod,
  type Terms,
} from "./data-types"
import { CUSTOMERS } from "./data-customers"
import { shift } from "./data-invoice-helpers"
import { INVOICES } from "./data-ledger"
import type { WorkKind } from "./data-work"

// ── Paid history ──

/** What each customer was billed monthly before the invoices above. */
const PAID_PLAN: Record<
  CustomerId,
  {
    count: number
    amount: number
    /** The work billed, taken in turn month by month. */
    jobs: { work: WorkKind; item: string }[]
    method: PaymentMethod
    day: number
    terms: Terms
  }
> = {
  kite: {
    count: 12,
    amount: 4350,
    jobs: [
      { work: "starter", item: "Starter Plan" },
      { work: "advisory", item: "Advisory Retainer" },
      { work: "onboarding", item: "Onboarding Pack" },
    ],
    method: "bank",
    day: 26,
    terms: 30,
  },
  atlas: {
    count: 12,
    amount: 5360,
    jobs: [
      { work: "advisory", item: "Advisory Retainer" },
      { work: "scale", item: "Scale Plan" },
    ],
    method: "bank",
    day: 12,
    terms: 30,
  },
  greenleaf: {
    count: 12,
    amount: 4640,
    jobs: [
      { work: "starter", item: "Starter Plan" },
      { work: "advisory", item: "Advisory Retainer" },
    ],
    method: "card",
    day: 10,
    terms: 30,
  },
  copperline: {
    count: 10,
    amount: 3190,
    jobs: [
      { work: "starter", item: "Starter Plan" },
      { work: "growth", item: "Growth Plan" },
    ],
    method: "bank",
    day: 13,
    terms: 30,
  },
  northwind: {
    count: 12,
    amount: 4020,
    jobs: [
      { work: "advisory", item: "Advisory Retainer" },
      { work: "starter", item: "Starter Plan" },
      { work: "growth", item: "Growth Plan" },
    ],
    method: "bank",
    day: 8,
    terms: 30,
  },
  lumen: {
    count: 9,
    amount: 8150,
    jobs: [
      { work: "growth", item: "Growth Plan" },
      { work: "advisory", item: "Advisory Retainer" },
    ],
    method: "bank",
    day: 9,
    terms: 30,
  },
  orbit: {
    count: 9,
    amount: 5800,
    jobs: [
      { work: "starter", item: "Starter Plan" },
      { work: "advisory", item: "Advisory Retainer" },
      { work: "scale", item: "Scale Plan" },
    ],
    method: "card",
    day: 8,
    terms: 30,
  },
  harbor: {
    count: 11,
    amount: 1740,
    jobs: [
      { work: "starter", item: "Starter Plan" },
      { work: "onboarding", item: "Onboarding Pack" },
    ],
    method: "card",
    day: 10,
    terms: 15,
  },
  summit: {
    count: 9,
    amount: 2320,
    jobs: [
      { work: "starter", item: "Starter Plan" },
      { work: "onboarding", item: "Onboarding Pack" },
    ],
    method: "card",
    day: 9,
    terms: 30,
  },
  pinecrest: {
    count: 9,
    amount: 5360,
    jobs: [
      { work: "advisory", item: "Advisory Retainer" },
      { work: "growth", item: "Growth Plan" },
    ],
    method: "card",
    day: 8,
    terms: 30,
  },
  mosaic: {
    count: 9,
    amount: 2610,
    jobs: [
      { work: "starter", item: "Starter Plan" },
      { work: "onboarding", item: "Onboarding Pack" },
    ],
    method: "bank",
    day: 11,
    terms: 30,
  },
  brightline: {
    count: 9,
    amount: 2610,
    jobs: [
      { work: "starter", item: "Starter Plan" },
      { work: "advisory", item: "Advisory Retainer" },
    ],
    method: "card",
    day: 7,
    terms: 30,
  },
  driftwood: {
    count: 5,
    amount: 1160,
    jobs: [
      { work: "starter", item: "Starter Plan" },
      { work: "onboarding", item: "Onboarding Pack" },
    ],
    method: "check",
    day: 10,
    terms: 30,
  },
}

const MONTH_INDEX = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]
/** Small month to month swings, so a retainer is not one flat number. */
const SWINGS = [1, 0.92, 1.08, 0.96, 1.12, 0.88]
const REMINDER_OFFSETS = [1, 8, 15, 36]

const dayOf = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)

/**
 * Invoice numbers run with the send day on one sequence, quotes and credit
 * notes taking the numbers between. The marks are the Dashboard queue's own
 * (INV-6758 on Sep 26 to INV-8140 on Nov 4) and the ledger's first year
 * before them; a day between two marks takes the number between them.
 */
const NUMBER_MARKS: [day: string, number: number][] = [
  ["2025-06-01", 2000],
  ["2026-09-26", 6758],
  ["2026-10-22", 7664],
  ["2026-10-29", 7918],
  ["2026-11-04", 8140],
]

const dayIndex = (day: string) => Date.parse(`${day}T00:00:00Z`) / 864e5

function numberOn(day: string) {
  const at = dayIndex(day)
  for (let index = 1; index < NUMBER_MARKS.length; index++) {
    const [fromDay, from] = NUMBER_MARKS[index - 1]
    const [toDay, to] = NUMBER_MARKS[index]
    if (at <= dayIndex(toDay))
      return Math.floor(
        from +
          ((to - from) * (at - dayIndex(fromDay))) /
            (dayIndex(toDay) - dayIndex(fromDay))
      )
  }
  return NUMBER_MARKS[NUMBER_MARKS.length - 1][1]
}

/** One paid invoice a month per customer, ending at their last history
 *  month and paid on its delay; older months repeat the same pattern. */
function paidHistory(): Invoice[] {
  const planned: Omit<Invoice, "id" | "number">[] = []
  for (const customerId of CUSTOMER_IDS) {
    const customer = CUSTOMERS[customerId]
    const plan = PAID_PLAN[customerId]
    const history = customer.history
    const lastMonth = MONTH_INDEX.indexOf(history[history.length - 1].month)
    for (let back = plan.count - 1; back >= 0; back--) {
      const issued = dayOf(2026, lastMonth - back, plan.day)
      const due = shift(issued, plan.terms)
      const delay = history[history.length - 1 - (back % history.length)].days
      const paidOn = shift(due, delay)
      const amount =
        Math.round((plan.amount * SWINGS[back % SWINGS.length]) / 10) * 10
      // The newest takes the second job, so it differs from the open ones.
      const job = plan.jobs[(back + 1) % plan.jobs.length]
      planned.push({
        customerId,
        work: job.work,
        // The contacts take turns, the newest going to the second one.
        contact: (back + 1) % (customer.others.length + 1),
        description: `${job.item}, ${MONTH_INDEX[new Date(`${issued}T00:00:00Z`).getUTCMonth()]}`,
        amount,
        currency: customer.currency,
        terms: plan.terms,
        issued,
        ownerId: customer.ownerId,
        state: "open",
        sent: [issued],
        opens:
          delay > 0 ? [shift(issued, 1), shift(due, 1)] : [shift(issued, 1)],
        reminders: REMINDER_OFFSETS.filter((offset) => offset < delay).map(
          (offset) => shift(due, offset)
        ),
        payments: [
          {
            id: `pay-${customerId}-${issued}`,
            day: paidOn,
            amount,
            method: plan.method,
          },
        ],
        credit: 0,
        promise: null,
        dispute: null,
        autoRemind: true,
        closedOn: null,
        closeReason: null,
        replacedBy: null,
        notes: [],
      })
    }
  }
  // Each takes its day's number, or the next free one after the last.
  const taken = new Set(INVOICES.map((invoice) => invoice.number))
  let last = 0
  return planned
    .sort((a, b) => a.issued.localeCompare(b.issued))
    .map((invoice) => {
      let number = Math.max(numberOn(invoice.issued), last + 1)
      while (taken.has(number)) number += 1
      last = number
      return { ...invoice, id: `inv-${number}`, number }
    })
}

/** The next number a sent invoice takes: the one after the Dashboard's
 *  newest, INV-8140. */
export const NEXT_NUMBER = 8141

/** The open list above, then every paid invoice before it. */
export const ALL_INVOICES: Invoice[] = [...INVOICES, ...paidHistory()]
