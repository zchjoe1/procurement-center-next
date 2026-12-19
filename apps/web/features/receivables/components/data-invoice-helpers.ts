import { ORDERS, type OrderRecord } from "@/features/dashboard/components/data"

import {
  CUSTOMER_IDS,
  TODAY,
  type Invoice,
  type Terms,
} from "./data-types"
import { CUSTOMERS } from "./data-customers"
import { PLAN_WORK } from "./data-work"

type Seed = Pick<
  Invoice,
  | "id"
  | "number"
  | "customerId"
  | "work"
  | "description"
  | "amount"
  | "terms"
  | "issued"
> &
  Partial<Invoice>

export const seed = (invoice: Seed): Invoice => ({
  contact: 0,
  currency: CUSTOMERS[invoice.customerId].currency,
  ownerId: CUSTOMERS[invoice.customerId].ownerId,
  state: "open",
  sent: invoice.number === null ? [] : [invoice.issued],
  opens: [],
  reminders: [],
  payments: [],
  credit: 0,
  promise: null,
  dispute: null,
  autoRemind: true,
  closedOn: null,
  closeReason: null,
  replacedBy: null,
  notes: [],
  ...invoice,
})

export const shift = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 864e5)
    .toISOString()
    .slice(0, 10)

// ── The Dashboard's queue ──

/** What its two disputed buyers question. */
const DISPUTES: Record<string, string> = {
  "INV-8088": "Says 1 of the 3 seats was never used",
  "INV-8024": "Says one of the 3 teams is not onboarded yet",
}

/**
 * One invoice of the Dashboard's queue, as this ledger keeps it. Number,
 * buyer, plan, seats, amount and day are the queue's; its buyer's company is
 * the customer who has them as a contact. The queue's stage reads as:
 * Collected or Clearing, paid that day; a partial stage, its share paid that
 * day, the rest promised by the due day on a payment plan; Disputed, a
 * dispute the next day; Past Due, a reseller's invoice due on receipt with a
 * reminder out; In Collections, handed to the agency four days on.
 */
function queueInvoice(order: OrderRecord): Invoice {
  const customerId = CUSTOMER_IDS.find((id) =>
    [CUSTOMERS[id].contact, ...CUSTOMERS[id].others].some(
      (person) => person.name === order.customer
    )
  )
  if (!customerId) throw new Error(`${order.customer} has no company here`)
  const customer = CUSTOMERS[customerId]
  const plan = PLAN_WORK[order.product]
  const number = Number(order.id.slice(4))
  const terms: Terms = order.channel === "Reseller" ? 0 : 30
  const paidInFull = order.status === "Paid"
  const paid = paidInFull
    ? order.amount
    : Math.round((order.amount * order.progress) / 1000) * 10
  const nextDay = shift(order.date, 1)
  const sinceSent = nextDay <= TODAY ? [nextDay] : []
  return seed({
    id: `inv-${number}`,
    number,
    customerId,
    work: plan.work,
    contact: [customer.contact, ...customer.others].findIndex(
      (person) => person.name === order.customer
    ),
    description: `${order.product}, ${order.quantity} ${order.quantity === 1 ? plan.unit : `${plan.unit}s`}`,
    amount: order.amount,
    currency: "USD",
    terms,
    issued: order.date,
    opens: [order.date],
    payments:
      paid > 0
        ? [
            {
              id: `pay-${number}`,
              day: order.date,
              amount: paid,
              method: order.channel === "Marketplace" ? "card" : "bank",
            },
          ]
        : [],
    promise:
      order.stage === "Payment Plan"
        ? { day: shift(order.date, terms), madeOn: order.date }
        : null,
    dispute: DISPUTES[order.id]
      ? { day: nextDay, note: DISPUTES[order.id] }
      : null,
    reminders: order.status === "Overdue" ? sinceSent : [],
    ...(order.stage === "In Collections"
      ? {
          state: "collections" as const,
          closedOn: shift(order.date, 4),
          notes: [
            {
              day: shift(order.date, 4),
              kind: "collections" as const,
              text: "Handed to the collections agency after the reseller stopped answering.",
            },
          ],
        }
      : {}),
  })
}

/** The Dashboard's queue: November to date and the eight before it. */
export const QUEUE: Invoice[] = ORDERS.map(queueInvoice)
