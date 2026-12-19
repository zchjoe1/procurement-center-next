/**
 * Margin's receivables, in the shape ReUI data-grid-advanced-28 reads: the
 * customers who buy its plans, the invoices they owe and the ones they paid.
 *
 * One ledger with the Dashboard's. Every invoice in its queue is here under
 * the same number, buyer, plan, amount and day (`QUEUE`, built from its
 * `ORDERS`), its buyers are the billing contacts of the companies below, the
 * numbers run on one sequence to INV-8140, and the open balance past due is
 * the KPI row's November figure. Swap `INVOICES` and `CUSTOMERS` for a real
 * ledger when there is one.
 */

export {
  CURRENCY_CODES,
  CURRENCIES,
  CUSTOMER_IDS,
  METHOD_LABELS,
  NEW_INVOICE_OWNER,
  OWNER_IDS,
  PAYMENT_METHODS,
  TERMS,
  TODAY,
  type Contact,
  type CurrencyCode,
  type Customer,
  type CustomerId,
  type Invoice,
  type InvoiceState,
  type Note,
  type NoteKind,
  type OwnerId,
  type Payment,
  type PaymentMethod,
  type Person,
  type Presence,
  type Terms,
} from "./data-types"
export { OWNERS } from "./data-people"
export { CUSTOMERS } from "./data-customers"
export { CUSTOMER_ICONS, CUSTOMER_TINTS } from "./data-icons"
export { WORK_ICONS, workOf, type WorkKind } from "./data-work"
export { INVOICES } from "./data-ledger"
export { ALL_INVOICES, NEXT_NUMBER } from "./data-paid-history"
