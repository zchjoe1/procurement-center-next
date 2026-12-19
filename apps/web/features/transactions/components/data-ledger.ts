import { ORDERS } from "@/features/dashboard/components/data"
import {
  ALL_INVOICES,
  CUSTOMERS,
  type CurrencyCode,
  type Invoice,
} from "@/features/receivables/components/data"
import { type AuditEvent, type Cluster, type Environment } from "./data-types"
import { ACTORS } from "./data-constants"
import { ANCHOR_EVENTS } from "./data-anchor-events"
import { BACKGROUND, buildBackgroundEvents, sessionOf } from "./data-background"
import {
  BASE32,
  HEX,
  MINUTE_MS,
  REFERENCE_MS,
  eventId,
  hashOf,
  isoOf,
  token,
} from "./data-utils"

// ── The receivables ledger: the Dashboard's invoices, as Receivables keeps them ──

/** Each invoice's currency books in the entity that bills in it. */
const CURRENCY_ENTITY: Record<CurrencyCode, Environment> = {
  USD: "us",
  CAD: "us",
  GBP: "uk",
  EUR: "de",
}

/** Invoices are revenue, so they carry the go-to-market cost center. */
const ENTITY_REVENUE_CENTER: Record<Environment, Cluster | undefined> = {
  us: "US-GTM",
  uk: "UK-OPS",
  de: undefined,
}

/** The Dashboard queue's stage per invoice: Clearing is paid, not yet landed. */
const QUEUE_STAGE = new Map(ORDERS.map((order) => [order.id, order.stage]))

export const formatMoney = (amount: number, currency: CurrencyCode) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount)

const lowerFirst = (text: string) =>
  text.charAt(0).toLowerCase() + text.slice(1)
/** Minutes after midnight UTC on an ISO day. */
const atOn = (day: string, minutes: number) =>
  Date.parse(`${day}T00:00:00Z`) + minutes * MINUTE_MS

type LedgerStep = Pick<
  AuditEvent,
  "actorId" | "action" | "category" | "source" | "authMethod" | "summary"
> & { atMs: number }

/** How an invoice that left the queue says so; `reason` is ": why." or ".". */
const CLOSE_STEPS: Partial<
  Record<
    Invoice["state"],
    (id: string, reason: string) => Pick<LedgerStep, "action" | "summary">
  >
> = {
  void: (id, reason) => ({
    action: "invoice.void",
    summary: `Voided ${id}${reason}`,
  }),
  writtenOff: (id, reason) => ({
    action: "invoice.write_off",
    summary: `Wrote off ${id}${reason}`,
  }),
  collections: (id) => ({
    action: "invoice.collections",
    summary: `Handed ${id} to the collections agency.`,
  }),
}

/**
 * What one invoice put in the ledger: its issue, each payment, a dispute and
 * how it left the queue. Days are Receivables'; the time of day comes from the
 * invoice number, inside office hours and before 13:20, so the last hour keeps
 * to the hand-written entries above. A payment the day the invoice went out
 * lands after it.
 */
function ledgerSteps(invoice: Invoice): LedgerStep[] {
  if (invoice.number === null) return []
  const number = invoice.number
  const customer = CUSTOMERS[invoice.customerId].name
  const id = `INV-${number}`
  const money = (amount: number) => formatMoney(amount, invoice.currency)
  const issuedAt = atOn(invoice.issued, 510 + (hashOf(number) % 180))
  const steps: LedgerStep[] = [
    {
      atMs: issuedAt,
      actorId: invoice.ownerId,
      action: "invoice.issue",
      category: "invoice",
      source: "web",
      authMethod: "sso_mfa",
      summary: `Issued ${id} to ${customer}: ${invoice.description}, ${money(invoice.amount)}.`,
    },
  ]

  const due = invoice.amount - invoice.credit
  let paid = 0
  invoice.payments.forEach((payment, k) => {
    paid += payment.amount
    const spread = hashOf(number * 7 + k)
    const card = payment.method === "card"
    const tail =
      QUEUE_STAGE.get(id) === "Clearing"
        ? "the transfer is still clearing"
        : paid >= due
          ? "paid in full"
          : `${money(due - paid)} still open`
    steps.push({
      atMs:
        payment.day === invoice.issued
          ? issuedAt + (20 + (spread % 90)) * MINUTE_MS
          : atOn(payment.day, 540 + (spread % 240)),
      actorId: card ? "stripe" : "n8n",
      action: card ? "payment.capture" : "payment.receive",
      category: "payment",
      source: card ? "stripe" : "api",
      authMethod: "service_key",
      summary: card
        ? `Captured a ${money(payment.amount)} card payment from ${customer} for ${id}; ${tail}.`
        : `Matched a ${money(payment.amount)} ${payment.method === "check" ? "check" : "bank transfer"} from ${customer} to ${id}; ${tail}.`,
    })
  })

  if (invoice.dispute) {
    const card = invoice.payments.at(-1)?.method === "card"
    steps.push({
      atMs: atOn(invoice.dispute.day, 540 + (hashOf(number * 11) % 240)),
      actorId: card ? "stripe" : invoice.ownerId,
      action: "dispute.open",
      category: "invoice",
      source: card ? "stripe" : "web",
      authMethod: card ? "service_key" : "sso_mfa",
      summary: `${customer} disputed ${id}: ${lowerFirst(invoice.dispute.note)}.`,
    })
  }

  const close = invoice.closedOn ? CLOSE_STEPS[invoice.state] : undefined
  if (invoice.closedOn && close)
    steps.push({
      atMs: atOn(invoice.closedOn, 600 + (hashOf(number * 13) % 180)),
      actorId: invoice.ownerId,
      category: "invoice",
      source: "web",
      authMethod: "sso_mfa",
      ...close(
        id,
        invoice.closeReason ? `: ${lowerFirst(invoice.closeReason)}` : "."
      ),
    })
  return steps
}

/** The ledger's entries inside the background's 30 days. */
export function buildLedgerEvents(): AuditEvent[] {
  const from = REFERENCE_MS - BACKGROUND.toMinutes * MINUTE_MS
  return ALL_INVOICES.flatMap((invoice) =>
    ledgerSteps(invoice).map((step) => ({ invoice, step }))
  )
    .filter(({ step }) => step.atMs > from && step.atMs <= REFERENCE_MS)
    .map(({ invoice, step }, j): AuditEvent => {
      const environment = CURRENCY_ENTITY[invoice.currency]
      const { atMs: minute, ...fields } = step
      // Seconds inside the minute, so the times read like the rest of the log.
      const atMs = minute + (hashOf(j * 3 + 1) % 60) * 1000
      return {
        id: eventId(j + 20_000),
        at: isoOf(atMs),
        ...fields,
        // Named by its number, as the Dashboard's queue names it, so the row
        // and Record history are one invoice and no company name is cut in
        // the block's 204px column; the customer is in the summary and its
        // record id is Receivables' own.
        resource: {
          type: "invoice",
          name: `INV-${invoice.number}`,
          id: invoice.id,
        },
        environment,
        cluster: ENTITY_REVENUE_CENTER[environment],
        ip: ACTORS[step.actorId].ip,
        sessionId: sessionOf(step.actorId, step.source, atMs),
        requestId: `req_01JC${token(j + 7000, 6, BASE32)}`,
        traceId: token(j + 8000, 32, HEX),
        outcome: "success",
      }
    })
}
/** The whole ledger trail, newest first. */
export const EVENTS: AuditEvent[] = [
  ...ANCHOR_EVENTS,
  ...buildBackgroundEvents(),
  ...buildLedgerEvents(),
].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
