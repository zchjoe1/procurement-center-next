import {
  CURRENCIES,
  CUSTOMERS,
  TODAY,
  type CurrencyCode,
  type Customer,
  type Invoice,
} from "./data"
import {
  addDays,
  dayNumber,
  daysBetween,
  delayText,
  formatDay,
  formatMoney,
  plural,
  relativeDay,
} from "./format"

export const toUsd = (amount: number, currency: CurrencyCode) =>
  Math.round(amount * CURRENCIES[currency].usdRate)

export const customerOf = (invoice: Invoice): Customer =>
  CUSTOMERS[invoice.customerId]

/** "INV-1044", or "Draft" before it is sent. */
/** The person this invoice went to. */
export const contactOf = (invoice: Invoice) => {
  const customer = customerOf(invoice)
  return invoice.contact === 0
    ? customer.contact
    : (customer.others[invoice.contact - 1] ?? customer.contact)
}

export const labelOf = (invoice: Invoice) =>
  invoice.number === null ? "Draft" : `INV-${invoice.number}`

export const dueOf = (invoice: Invoice) =>
  addDays(invoice.issued, invoice.terms)

export const totalOf = (invoice: Invoice) => invoice.amount - invoice.credit

export const paidOf = (invoice: Invoice) =>
  invoice.payments.reduce((sum, payment) => sum + payment.amount, 0)

/** What is still owed. Drafts, voids and write-offs owe nothing. */
export function balanceOf(invoice: Invoice) {
  if (invoice.state !== "open" && invoice.state !== "collections") return 0
  return Math.max(0, totalOf(invoice) - paidOf(invoice))
}

export const balanceUsdOf = (invoice: Invoice) =>
  toUsd(balanceOf(invoice), invoice.currency)

/** Days past the due day; negative while it is not due yet. */
export const lateOf = (invoice: Invoice) => daysBetween(dueOf(invoice), TODAY)

export const isOpen = (invoice: Invoice) =>
  (invoice.state === "open" || invoice.state === "collections") &&
  balanceOf(invoice) > 0

export const lastPaymentOf = (invoice: Invoice) =>
  invoice.payments[invoice.payments.length - 1] ?? null

// ── Status ──

export type Status =
  | "draft"
  | "due"
  | "late"
  | "disputed"
  | "collections"
  | "paid"
  | "void"
  | "writtenOff"

export function statusOf(invoice: Invoice): Status {
  if (invoice.state === "draft") return "draft"
  if (invoice.state === "void") return "void"
  if (invoice.state === "writtenOff") return "writtenOff"
  if (balanceOf(invoice) === 0) return "paid"
  if (invoice.state === "collections") return "collections"
  if (invoice.dispute) return "disputed"
  return lateOf(invoice) > 0 ? "late" : "due"
}

/** Aging buckets, the one colour scale for badges, clips and the chart. */
export type Tone =
  "current" | "late" | "overdue" | "paid" | "disputed" | "collections" | "muted"

/** 1 to 30 days late is "late"; past 30 days it is "overdue". */
export const toneOfDays = (days: number): "paid" | "late" | "overdue" =>
  days <= 0 ? "paid" : days <= 30 ? "late" : "overdue"

export function toneOf(invoice: Invoice): Tone {
  switch (statusOf(invoice)) {
    case "due":
      return "current"
    case "late":
      return lateOf(invoice) > 30 ? "overdue" : "late"
    case "disputed":
      return "disputed"
    case "collections":
      return "collections"
    case "paid":
      return "paid"
    default:
      return "muted"
  }
}

export function statusLabel(invoice: Invoice) {
  const late = lateOf(invoice)
  switch (statusOf(invoice)) {
    case "draft":
      return "Draft"
    case "void":
      return "Void"
    case "writtenOff":
      return "Written Off"
    case "paid":
      return "Paid"
    case "collections":
      return "Collections"
    case "disputed":
      return "Disputed"
    case "late":
      return `${late}d late`
    default:
      return late === 0 ? "Due today" : `Due in ${-late}d`
  }
}

/** Sort weight: the latest, then disputes, then what falls due soonest. */
export function urgencyOf(invoice: Invoice) {
  const status = statusOf(invoice)
  if (status === "late" || status === "disputed") return lateOf(invoice)
  if (status === "due" || status === "collections") return lateOf(invoice)
  if (status === "draft") return -1000
  return -2000 - daysBetween(invoice.closedOn ?? invoice.issued, TODAY)
}

// ── Customers ──

/** Their usual delay, from the last invoices they paid. */
function usualDelayOf(customer: Customer) {
  const days = customer.history.map((entry) => entry.days)
  return Math.round(days.reduce((sum, day) => sum + day, 0) / days.length)
}

export const usualText = (customer: Customer) => {
  const delay = usualDelayOf(customer)
  return delay === 0
    ? "usually pays on time"
    : `usually pays ${delayText(delay)}`
}

// ── Reminders ──

/** Days after the due day each step goes out. */
export const STEP_OFFSETS = [1, 8, 15, 36] as const
export const STEP_LABELS = [
  "1 Day Late",
  "1 Week Late",
  "2 Weeks Late",
  "Final Notice",
] as const
/** Each step as said in a sentence; `stepText` starts one. */
const STEP_PHRASES = [
  "1 day late reminder",
  "1 week late reminder",
  "2 weeks late reminder",
  "final notice",
] as const
export const stepText = (step: number) => {
  const phrase = STEP_PHRASES[Math.min(step, STEP_PHRASES.length - 1)]
  return phrase[0].toUpperCase() + phrase.slice(1)
}
const FINAL = STEP_OFFSETS.length - 1

export type ReminderState = "sent" | "held" | "scheduled" | "paused"

interface ReminderRow {
  step: number
  day: string
  state: ReminderState
  /** Why a scheduled step may still not go. */
  condition?: string
}

/** A promise not yet due holds the reminders until the day after it. */
export const promiseActive = (invoice: Invoice) =>
  invoice.promise !== null && dayNumber(invoice.promise.day) >= dayNumber(TODAY)

const promiseMissed = (invoice: Invoice) =>
  invoice.promise !== null && !promiseActive(invoice)

/** The reminder steps sent, held and still to come. */
export function reminderPlanOf(invoice: Invoice): ReminderRow[] {
  const rows: ReminderRow[] = invoice.reminders.map((day, step) => ({
    step,
    day,
    state: "sent",
  }))
  if (!isOpen(invoice) || invoice.state === "collections") return rows
  const sent = invoice.reminders.length
  if (sent > FINAL) return rows
  const due = dueOf(invoice)
  const scheduled = addDays(due, STEP_OFFSETS[sent])
  const tomorrow = addDays(TODAY, 1)

  if (invoice.dispute || !invoice.autoRemind) {
    // The day it would have gone; it waits there until reminders resume.
    rows.push({
      step: sent,
      day: scheduled,
      state: "paused",
      condition: invoice.dispute ? "while disputed" : "auto reminders off",
    })
    return rows
  }

  if (promiseActive(invoice) && invoice.promise) {
    // A missed promise goes straight to the final notice.
    const after = addDays(invoice.promise.day, 1)
    if (sent < FINAL && dayNumber(scheduled) <= dayNumber(invoice.promise.day))
      rows.push({ step: sent, day: scheduled, state: "held" })
    rows.push({
      step: FINAL,
      day: after,
      state: "scheduled",
      condition: "if the promise is missed",
    })
    return rows
  }

  rows.push({
    step: sent,
    day: dayNumber(scheduled) < dayNumber(tomorrow) ? tomorrow : scheduled,
    state: "scheduled",
    condition: "if still unpaid",
  })
  return rows
}

/** The next reminder that will really go out, if any. */
const nextReminderOf = (invoice: Invoice) =>
  reminderPlanOf(invoice).find((row) => row.state === "scheduled") ?? null

// ── Expected payment ──

type Expectation =
  | { kind: "paid"; day: string }
  | { kind: "promise"; day: string; confidence: 1 | 2 | 3 }
  | { kind: "forecast"; day: string; confidence: 1 | 2 | 3 }
  | { kind: "risk" }
  | { kind: "hold" }
  | { kind: "agency" }
  | { kind: "draft" }
  | { kind: "none" }

const confidenceOf = (delay: number): 1 | 2 | 3 =>
  delay <= 2 ? 3 : delay <= 10 ? 2 : 1

/** A promise when there is one, else the due day moved by their usual delay. */
export function expectationOf(invoice: Invoice): Expectation {
  const status = statusOf(invoice)
  if (status === "draft") return { kind: "draft" }
  if (status === "void" || status === "writtenOff") return { kind: "none" }
  if (status === "paid")
    return { kind: "paid", day: lastPaymentOf(invoice)?.day ?? TODAY }
  if (status === "collections") return { kind: "agency" }
  if (status === "disputed") return { kind: "hold" }
  const delay = usualDelayOf(customerOf(invoice))
  if (promiseActive(invoice) && invoice.promise)
    return {
      kind: "promise",
      day: invoice.promise.day,
      confidence: delay <= 5 ? 3 : 2,
    }
  if (lateOf(invoice) > 0) return { kind: "risk" }
  const day = addDays(dueOf(invoice), delay)
  return {
    kind: "forecast",
    // Never a day already gone: the earliest it can land is today.
    day: dayNumber(day) < dayNumber(TODAY) ? TODAY : day,
    confidence: confidenceOf(delay),
  }
}

export const CONFIDENCE_LABEL = {
  3: "On track",
  2: "Might slip",
  1: "Likely late",
} as const

/** The pay day the expected-cash totals count, when there is one. */
export function expectedDayOf(invoice: Invoice) {
  const expected = expectationOf(invoice)
  return expected.kind === "promise" || expected.kind === "forecast"
    ? expected.day
    : null
}

// ── Next step ──

export type StepAction =
  | "send"
  | "dispute"
  | "call"
  | "resend"
  | "collections"
  | "wait"
  | "reminder"
  | "paused"
  | "agency"
  | "receipt"
  | "replaced"
  | "badDebt"

export type Lane = "needs" | "waiting" | "drafts" | "closed"

export interface NextStep {
  action: StepAction
  label: string
  /** Who does it: the owner, or nobody when it runs by itself. */
  yours: boolean
  why: string
  lane: Lane
}

const lastOf = (days: string[]) =>
  days.length > 0 ? days[days.length - 1] : null

/** The customer's other open invoices, for "owes X across N invoices". */
function customerOpenOf(invoice: Invoice, all: Invoice[]) {
  const open = all.filter(
    (item) => item.customerId === invoice.customerId && isOpen(item)
  )
  const total = open.reduce((sum, item) => sum + balanceOf(item), 0)
  return { count: open.length, total }
}

/** The rules a collector follows, in order; the first that applies wins. */
export function nextStepOf(invoice: Invoice, all: Invoice[]): NextStep {
  const customer = customerOf(invoice)
  const contact = contactOf(invoice).name
  const status = statusOf(invoice)
  const late = lateOf(invoice)
  const balance = formatMoney(balanceOf(invoice), invoice.currency)

  if (status === "draft")
    return {
      action: "send",
      label: "Review and Send",
      yours: true,
      lane: "drafts",
      why: `Not sent yet. Planned to go to ${contact} ${invoice.issued === TODAY ? "today" : `on ${formatDay(invoice.issued)}`}, due ${invoice.terms} days after it is sent.`,
    }
  if (status === "void")
    return {
      action: "replaced",
      label: invoice.replacedBy ? "Reissued" : "Voided",
      yours: false,
      lane: "closed",
      why: `Voided ${formatDay(invoice.closedOn ?? TODAY)}. ${invoice.closeReason ?? ""}`.trim(),
    }
  if (status === "writtenOff")
    return {
      action: "badDebt",
      label: "Bad Debt",
      yours: false,
      lane: "closed",
      why: `Written off ${formatDay(invoice.closedOn ?? TODAY)}, ${plural(daysBetween(dueOf(invoice), invoice.closedOn ?? TODAY), "day")} after the due date. ${invoice.closeReason ?? ""}`.trim(),
    }
  if (status === "paid") {
    const payment = lastPaymentOf(invoice)
    const delay = payment ? daysBetween(dueOf(invoice), payment.day) : 0
    return {
      action: "receipt",
      label: "Receipt Sent",
      yours: false,
      lane: "closed",
      why: `Paid in full ${payment ? formatDay(payment.day) : ""}, ${delayText(delay)}. The receipt went out the same day.`,
    }
  }
  if (status === "collections")
    return {
      action: "agency",
      label: "With Collections",
      yours: false,
      lane: "waiting",
      why: `Handed to the collections agency ${formatDay(invoice.closedOn ?? TODAY)} with ${balance} owed.`,
    }
  if (status === "disputed" && invoice.dispute)
    return {
      action: "dispute",
      label: "Review Dispute",
      yours: true,
      lane: "needs",
      why: `${contact} disputed it ${formatDay(invoice.dispute.day)}: ${invoice.dispute.note.toLowerCase()}. Reminders are paused until it is settled.`,
    }
  if (promiseActive(invoice) && invoice.promise)
    return {
      action: "wait",
      label: `Wait for ${formatDay(invoice.promise.day)}`,
      yours: false,
      lane: "waiting",
      why: `${contact} promised to pay ${balance} by ${formatDay(invoice.promise.day)}. Reminders hold until then.`,
    }
  if (promiseMissed(invoice) && invoice.promise)
    return {
      action: "call",
      label: `Call ${contact}`,
      yours: true,
      lane: "needs",
      why: `${contact} promised ${formatDay(invoice.promise.day)} and has not paid. ${balance} is still open.`,
    }

  const lastSent = lastOf(invoice.sent) ?? invoice.issued
  const lastOpen = lastOf(invoice.opens)
  const openedSinceSend =
    lastOpen !== null && dayNumber(lastOpen) >= dayNumber(lastSent)
  if (!openedSinceSend && daysBetween(lastSent, TODAY) >= 3)
    return {
      action: "resend",
      label: "Resend Invoice",
      yours: true,
      lane: "needs",
      why: `Sent ${formatDay(lastSent)} and never opened. It is due ${late < 0 ? relativeDay(-late) : late === 0 ? "today" : `${plural(late, "day")} ago`}, so check the address and send it again.`,
    }

  const sent = invoice.reminders.length
  const others = customerOpenOf(invoice, all)
  const owes =
    others.count > 1
      ? ` ${customer.name} owes ${formatMoney(others.total, invoice.currency)} across ${others.count} invoices.`
      : ""
  if (late > 0 && sent >= STEP_OFFSETS.length) {
    const quiet = lastOpen ? daysBetween(lastOpen, TODAY) : late
    if (late > 60 && quiet >= 14)
      return {
        action: "collections",
        label: "Hand to Collections",
        yours: true,
        lane: "needs",
        why: `All ${sent} reminders are out and ${contact} last opened one ${plural(quiet, "day")} ago.${owes}`,
      }
    return {
      action: "call",
      label: `Call ${contact}`,
      yours: true,
      lane: "needs",
      why: `The final notice went out ${formatDay(invoice.reminders[sent - 1])}${lastOpen ? ` and was opened ${formatDay(lastOpen)}` : ""}, with no reply.${owes}`,
    }
  }
  const next = nextReminderOf(invoice)
  if (late > 0 && sent >= 3)
    return {
      action: "call",
      label: `Call ${contact}`,
      yours: true,
      lane: "needs",
      why: `${sent} reminders and no promise yet. A call can get a date${next ? ` before the final notice goes out ${formatDay(next.day)}` : ""}.${owes}`,
    }
  if (!invoice.autoRemind)
    return {
      action: "paused",
      label: "Reminders Off",
      yours: false,
      lane: "waiting",
      why: `Automatic reminders are off for this invoice. ${contactOf(invoice).name} ${usualText(customer)}.`,
    }
  if (next)
    return {
      action: "reminder",
      label: `Reminder ${formatDay(next.day)}`,
      yours: false,
      lane: "waiting",
      why:
        late > 0
          ? `${plural(late, "day")} late. The ${STEP_PHRASES[next.step]} goes out ${formatDay(next.day)} if it is still open.`
          : `Due ${formatDay(dueOf(invoice))}. ${contact} ${usualText(customer)}, and the first reminder goes out ${formatDay(next.day)} if it is still open.`,
    }
  return {
    action: "reminder",
    label: "Watching",
    yours: false,
    lane: "waiting",
    why: `Due ${formatDay(dueOf(invoice))}.`,
  }
}
