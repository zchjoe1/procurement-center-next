import * as z from "zod"

import {
  CURRENCY_CODES,
  CUSTOMER_IDS,
  OWNER_IDS,
  PAYMENT_METHODS,
  TERMS,
  TODAY,
  type Invoice,
} from "./data"
import { formatMoney } from "./format"
import { type CallOutcome } from "./invoice-actions"
import { balanceOf, paidOf } from "./invoice-math"

/**
 * What the receivables forms accept, as Zod schemas their React Hook Form
 * resolvers read: an invoice's form and the view's three popovers. Each
 * message is one sentence that says what to do. The limits are the ones the
 * fields held before: a description fits the grid's line at 48 characters
 * (the longest seeded one is 31), a note 140. A rule that needs the invoice
 * itself, what is owed or already paid, is a schema built for that invoice.
 */

export const DESCRIPTION_MAX = 48
export const NOTE_MAX = 140

/** Every day the forms keep is an ISO day, as the calendar picks it. */
const day = z.iso.date("Pick a valid day.")

const note = z
  .string()
  .trim()
  .max(NOTE_MAX, `Keep the note under ${NOTE_MAX} characters.`)

/** The money field holds null while it is empty, and clears zero and below.
 *  As a refinement it also narrows what the schema outputs to a number. */
const entered = (value: number | null): value is number =>
  value !== null && value > 0

// ── Invoice ──

const invoiceFields = z.object({
  customerId: z
    .enum(CUSTOMER_IDS)
    .nullable()
    .refine((value) => value !== null, "Pick the customer to bill."),
  description: z
    .string()
    .trim()
    .min(2, "Say what the invoice is for.")
    .max(
      DESCRIPTION_MAX,
      `Keep the description under ${DESCRIPTION_MAX} characters.`
    ),
  amount: z.number().nullable().refine(entered, "Enter the amount."),
  currency: z.enum(CURRENCY_CODES, "Pick a currency."),
  terms: z.literal(TERMS, "Pick the terms."),
  issued: day,
  ownerId: z.enum(OWNER_IDS, "Pick an owner."),
})

/** What the form holds: no customer and no amount yet on a new invoice. */
export type InvoiceInput = z.input<typeof invoiceFields>
/** What a save hands on, every field filled in. */
export type InvoiceValues = z.output<typeof invoiceFields>

/** An invoice's form, new or edited. A draft goes out today or later, a sent
 *  invoice was issued by today, and once money is in it bills at least what
 *  was paid or credited, in the currency it is billed in. */
export function invoiceSchema(invoice: Invoice | null) {
  const draft = !invoice || invoice.state === "draft"
  const paid = invoice ? paidOf(invoice) + invoice.credit : 0
  return invoiceFields.superRefine((values, ctx) => {
    if (draft && values.issued < TODAY)
      ctx.addIssue({
        code: "custom",
        path: ["issued"],
        message: "Pick today or a later day.",
      })
    if (!draft && values.issued > TODAY)
      ctx.addIssue({
        code: "custom",
        path: ["issued"],
        message: "Pick today or an earlier day.",
      })
    if (entered(values.amount) && values.amount < paid)
      ctx.addIssue({
        code: "custom",
        path: ["amount"],
        message: `At least the ${formatMoney(paid, values.currency)} already paid or credited.`,
      })
  })
}

// ── Record payment ──

/** What came in, when and how: no more than is owed, on a day between the
 *  invoice's issue and today. The amount the form saves is never empty. */
export function paymentSchema(invoice: Invoice) {
  const balance = balanceOf(invoice)
  return z.object({
    amount: z
      .number()
      .nullable()
      .refine(entered, "Enter the amount received.")
      .refine(
        (amount) => !entered(amount) || amount <= balance,
        `No more than the ${formatMoney(balance, invoice.currency)} owed.`
      ),
    day: day
      .refine(
        (value) => value >= invoice.issued,
        "Pick a day on or after the issue day."
      )
      .refine((value) => value <= TODAY, "Pick today or an earlier day."),
    method: z.enum(PAYMENT_METHODS, "Pick a method."),
  })
}

export type PaymentInput = z.input<ReturnType<typeof paymentSchema>>

// ── Log call ──

/** A promise needs a day to pay by, after today; a dispute says what the
 *  customer questions. */
export const callSchema = z
  .object({
    outcome: z.enum(
      ["promised", "noAnswer", "disputed"],
      "Pick an outcome."
    ) satisfies z.ZodType<CallOutcome>,
    day,
    note,
  })
  .superRefine((values, ctx) => {
    if (values.outcome === "promised" && values.day <= TODAY)
      ctx.addIssue({
        code: "custom",
        path: ["day"],
        message: "Pick a day after today.",
      })
    if (values.outcome === "disputed" && values.note.length < 3)
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "Say what they question.",
      })
  })

export type CallValues = z.infer<typeof callSchema>

// ── Settle dispute ──

/** The amount stands, or part of it is credited: some credit, and less than
 *  what is owed, since crediting all of it is a void. */
export function disputeSchema(invoice: Invoice) {
  const balance = balanceOf(invoice)
  return z
    .object({
      settlement: z.enum(["stands", "credit"], "Pick an outcome."),
      credit: z.number().nullable(),
      note,
    })
    .superRefine((values, ctx) => {
      if (values.settlement !== "credit") return
      if (!entered(values.credit))
        ctx.addIssue({
          code: "custom",
          path: ["credit"],
          message: "Enter the credit.",
        })
      else if (values.credit >= balance)
        ctx.addIssue({
          code: "custom",
          path: ["credit"],
          message: `Less than the ${formatMoney(balance, invoice.currency)} owed; void it instead.`,
        })
    })
}

export type DisputeValues = z.infer<ReturnType<typeof disputeSchema>>
