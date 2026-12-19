import type { WorkKind } from "./data-work"

/** The demo's "today"; every relative figure is counted from it. */
export const TODAY = "2026-11-04"

// ── Money ──

export const CURRENCY_CODES = ["USD", "EUR", "GBP", "CAD"] as const
export type CurrencyCode = (typeof CURRENCY_CODES)[number]

/** Totals are kept in USD at these rates; each invoice keeps its currency. */
export const CURRENCIES: Record<
  CurrencyCode,
  { label: string; symbol: string; flag: string; usdRate: number }
> = {
  USD: { label: "US dollar", symbol: "$", flag: "us", usdRate: 1 },
  EUR: { label: "Euro", symbol: "€", flag: "eu", usdRate: 1.08 },
  GBP: { label: "Pound sterling", symbol: "£", flag: "gb", usdRate: 1.27 },
  CAD: { label: "Canadian dollar", symbol: "CA$", flag: "ca", usdRate: 0.73 },
}

/** Days to pay. Net 0 is due on receipt: the Dashboard's reseller orders,
 *  which its queue shows past due a day or two after they are sent. */
export const TERMS = [0, 15, 30, 45] as const
export type Terms = (typeof TERMS)[number]

export const PAYMENT_METHODS = ["bank", "card", "check"] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  bank: "Bank transfer",
  card: "Card",
  check: "Check",
}

// ── People ──

export const OWNER_IDS = ["anika", "mira", "tomas"] as const
export type OwnerId = (typeof OWNER_IDS)[number]

/** Whether an owner is around now; the grid shows it on their face. */
export type Presence = "online" | "away" | "offline"

export interface Person {
  name: string
  /** A portrait URL; without one the initials show. */
  avatar?: string
  role?: string
  /** Owners only. */
  presence?: Presence
}

/** Who a new invoice belongs to until its customer brings their own: the
 *  signed-in account. */
export const NEW_INVOICE_OWNER: OwnerId = "mira"

// ── Customers ──

export const CUSTOMER_IDS = [
  "kite",
  "atlas",
  "greenleaf",
  "copperline",
  "northwind",
  "lumen",
  "orbit",
  "harbor",
  "summit",
  "pinecrest",
  "mosaic",
  "brightline",
  "driftwood",
] as const
export type CustomerId = (typeof CUSTOMER_IDS)[number]

export type Contact = Person & { email: string; phone: string }

export interface Customer {
  name: string
  /** What the business does, read in the sheet. */
  kind: string
  currency: CurrencyCode
  ownerId: OwnerId
  contact: Contact
  /** More billing contacts; an invoice says which one it went to. */
  others: Contact[]
  /** Days late (negative is early) on their last paid invoices, oldest
   *  first; the paid history below is built from it. */
  history: { month: string; days: number }[]
}

// ── Invoices ──

export type InvoiceState =
  "draft" | "open" | "collections" | "void" | "writtenOff"

export interface Payment {
  id: string
  day: string
  /** In the invoice's currency. */
  amount: number
  method: PaymentMethod
}

/** Things people did that the dates alone do not say. */
export type NoteKind =
  | "call"
  | "credit"
  | "resolved"
  | "edited"
  | "paused"
  | "resumed"
  | "assigned"
  | "collections"

export interface Note {
  day: string
  kind: NoteKind
  text: string
}

export interface Invoice {
  id: string
  /** Set when the invoice is sent; a draft has none. */
  number: number | null
  customerId: CustomerId
  description: string
  /** What it bills, drawn on its row. */
  work: WorkKind
  /** Which of the customer's contacts it went to: 0 is the main one. */
  contact: number
  /** In the invoice's currency, whole units. */
  amount: number
  currency: CurrencyCode
  terms: Terms
  /** The day it was sent, or a draft's planned send day. */
  issued: string
  ownerId: OwnerId
  state: InvoiceState
  /** The days it went to the contact: the first send, then any resends. */
  sent: string[]
  /** Each day the contact opened it, once per open. */
  opens: string[]
  /** The days each reminder step went out, in step order. */
  reminders: string[]
  payments: Payment[]
  /** Credit notes against the amount, in the invoice's currency. */
  credit: number
  promise: { day: string; madeOn: string } | null
  dispute: { day: string; note: string } | null
  autoRemind: boolean
  /** The day it left the queue: voided, written off or handed over. */
  closedOn: string | null
  closeReason: string | null
  replacedBy: string | null
  notes: Note[]
}
