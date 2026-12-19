import {
  OWNERS,
  TODAY,
  type Invoice,
  type NoteKind,
  type OwnerId,
  type PaymentMethod,
} from "./data"
import { formatDay, formatMoney } from "./format"
import { balanceOf, contactOf, STEP_OFFSETS } from "./invoice-math"

const withNote = (invoice: Invoice, kind: NoteKind, text: string): Invoice => ({
  ...invoice,
  notes: [...invoice.notes, { day: TODAY, kind, text }],
})

/** A draft goes out today and takes its number. */
export const sendDraft = (invoice: Invoice, number: number): Invoice => ({
  ...invoice,
  number,
  state: "open",
  issued: TODAY,
  sent: [TODAY],
})

export const recordPayment = (
  invoice: Invoice,
  payment: { id: string; amount: number; day: string; method: PaymentMethod }
): Invoice => ({
  ...invoice,
  payments: [...invoice.payments, payment].sort((a, b) =>
    a.day.localeCompare(b.day)
  ),
})

/** The next reminder step, now; null when every step is out. */
export const sendReminder = (invoice: Invoice): Invoice | null =>
  invoice.reminders.length >= STEP_OFFSETS.length
    ? null
    : { ...invoice, reminders: [...invoice.reminders, TODAY] }

export const resend = (invoice: Invoice): Invoice => ({
  ...invoice,
  sent: [...invoice.sent, TODAY],
})

export type CallOutcome = "promised" | "noAnswer" | "disputed"

export function logCall(
  invoice: Invoice,
  outcome: CallOutcome,
  details: { day?: string; note?: string }
): Invoice {
  const contact = contactOf(invoice).name
  const note = details.note?.trim()
  if (outcome === "promised" && details.day)
    return withNote(
      { ...invoice, promise: { day: details.day, madeOn: TODAY } },
      "call",
      `${contact} promised to pay ${formatMoney(balanceOf(invoice), invoice.currency)} by ${formatDay(details.day)}.${note ? ` ${note}` : ""}`
    )
  if (outcome === "disputed")
    return withNote(
      {
        ...invoice,
        dispute: { day: TODAY, note: note || "Questions the amount" },
      },
      "call",
      `${contact} disputed the invoice on a call.`
    )
  return withNote(
    invoice,
    "call",
    `Called ${contact}, no answer.${note ? ` ${note}` : ""}`
  )
}

/** Settles a dispute, with a credit note when part of it is conceded. */
export function resolveDispute(
  invoice: Invoice,
  credit: number,
  note: string
): Invoice {
  const settled = { ...invoice, dispute: null, credit: invoice.credit + credit }
  const reason = note.trim()
  return credit > 0
    ? withNote(
        settled,
        "credit",
        `Credited ${formatMoney(credit, invoice.currency)}.${reason ? ` ${reason}` : ""}`
      )
    : withNote(
        settled,
        "resolved",
        `Dispute settled, the amount stands.${reason ? ` ${reason}` : ""}`
      )
}

export const handToCollections = (invoice: Invoice): Invoice =>
  withNote(
    { ...invoice, state: "collections", closedOn: TODAY },
    "collections",
    `Handed to the collections agency with ${formatMoney(balanceOf(invoice), invoice.currency)} owed.`
  )

export const voidInvoice = (invoice: Invoice, reason: string): Invoice => ({
  ...invoice,
  state: "void",
  closedOn: TODAY,
  closeReason: reason,
})

export const writeOff = (invoice: Invoice, reason: string): Invoice => ({
  ...invoice,
  state: "writtenOff",
  closedOn: TODAY,
  closeReason: reason,
})

export const setAutoRemind = (invoice: Invoice, on: boolean): Invoice | null =>
  invoice.autoRemind === on
    ? null
    : withNote(
        { ...invoice, autoRemind: on },
        on ? "resumed" : "paused",
        on ? "Automatic reminders resumed." : "Automatic reminders paused."
      )

export const assignOwner = (
  invoice: Invoice,
  ownerId: OwnerId
): Invoice | null =>
  invoice.ownerId === ownerId
    ? null
    : withNote(
        { ...invoice, ownerId },
        "assigned",
        `Assigned to ${OWNERS[ownerId].name}.`
      )
