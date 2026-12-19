import { format } from "date-fns"
import * as z from "zod"

import {
  ORDER_STATUSES,
  PLANS,
  STAGES_BY_STATUS,
  type OrderRecord,
  type OrderStatus,
  type PlanOption,
} from "./data"
import { MAX_REPORT_DATE } from "./report-range"

/**
 * The invoice form's model: a draft holds what the fields show, numbers as
 * typed, and becomes an OrderRecord only once it passes invoiceSchema, the
 * rules its React Hook Form resolver reads.
 */

export interface InvoiceDraft {
  customer: string
  channel: string
  sku: string
  quantity: string
  /** yyyy-MM-dd, as OrderRecord stores it. */
  date: string
  status: OrderStatus
  stage: string
  progress: string
}

const MAX_CUSTOMER_LENGTH = 60
const MAX_QUANTITY = 999

const LATEST_INVOICE_DAY = format(MAX_REPORT_DATE, "yyyy-MM-dd")

export const NEW_INVOICE_DRAFT: InvoiceDraft = {
  customer: "",
  channel: "Direct",
  sku: "GROWTH-ANN",
  quantity: "1",
  date: LATEST_INVOICE_DAY,
  status: "Pending",
  stage: "Awaiting Payment",
  progress: "0",
}

export function planOf(sku: string): PlanOption {
  return PLANS.find((plan) => plan.sku === sku) ?? PLANS[0]
}

export function draftOf(order: OrderRecord): InvoiceDraft {
  return {
    customer: order.customer,
    channel: order.channel,
    sku: order.sku,
    quantity: String(order.quantity),
    date: order.date,
    status: order.status,
    stage: order.stage,
    progress: String(order.progress),
  }
}

/** A whole number in [min, max] typed as text, else null. */
function wholeNumber(text: string, min: number, max: number) {
  const value = Number(text.trim())
  return text.trim() !== "" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
    ? value
    : null
}

export function draftQuantity(draft: Pick<InvoiceDraft, "quantity">) {
  return wholeNumber(draft.quantity, 1, MAX_QUANTITY)
}

const percentOf = (text: string) => wholeNumber(text, 0, 100)

/** What a save accepts. The name is measured as it saves, spaces collapsed;
 *  a collected stage holds the percent to 100 once it is a percent at all. */
export const invoiceSchema = z
  .object({
    customer: z
      .string()
      .overwrite(cleanName)
      .min(1, "Enter the customer's name.")
      .max(
        MAX_CUSTOMER_LENGTH,
        `Keep the name to ${MAX_CUSTOMER_LENGTH} characters.`
      ),
    channel: z.string(),
    sku: z.string(),
    quantity: z
      .string()
      .refine(
        (text) => draftQuantity({ quantity: text }) !== null,
        `Enter a whole number from 1 to ${MAX_QUANTITY}.`
      ),
    date: z.string(),
    status: z.enum(ORDER_STATUSES),
    stage: z.string(),
    progress: z
      .string()
      .refine(
        (text) => percentOf(text) !== null,
        "Enter a whole percent, 0 to 100."
      ),
  })
  .superRefine((draft, ctx) => {
    const progress = percentOf(draft.progress)
    if (draft.stage === "Collected" && progress !== null && progress !== 100)
      ctx.addIssue({
        code: "custom",
        path: ["progress"],
        message: "A collected invoice is 100% collected.",
      })
  }) satisfies z.ZodType<InvoiceDraft>

/** A new status brings its first stage; Collected brings 100%. */
export function withStatus(
  draft: InvoiceDraft,
  status: OrderStatus
): InvoiceDraft {
  return withStage({ ...draft, status }, STAGES_BY_STATUS[status][0])
}

export function withStage(draft: InvoiceDraft, stage: string): InvoiceDraft {
  return {
    ...draft,
    stage,
    progress: stage === "Collected" ? "100" : draft.progress,
  }
}

/** The name as saved: trimmed, inner runs of spaces made one. */
export function cleanName(name: string) {
  return name.trim().replace(/\s+/g, " ")
}

export function initialsOf(name: string) {
  const words = cleanName(name).split(" ").filter(Boolean)
  const letters =
    words.length > 1
      ? `${words[0][0]}${words[words.length - 1][0]}`
      : (words[0] ?? "").slice(0, 2)
  return letters.toUpperCase()
}

/**
 * The record a valid draft saves as. `image` is the customer's photo, kept by
 * the caller only while the name is unchanged.
 */
export function invoiceFromDraft(
  draft: InvoiceDraft,
  { id, image }: { id: string; image: string }
): OrderRecord {
  const plan = planOf(draft.sku)
  const quantity = draftQuantity(draft) ?? 1
  const customer = cleanName(draft.customer)

  return {
    id,
    customer,
    initials: initialsOf(customer),
    image,
    product: plan.product,
    sku: plan.sku,
    channel: draft.channel,
    quantity,
    date: draft.date,
    amount: quantity * plan.unitPrice,
    stage: draft.stage,
    progress: Number(draft.progress.trim()),
    status: draft.status,
  }
}

/** The number after the highest INV- in the seed; numbers are never reused. */
export function nextInvoiceNumber(orders: OrderRecord[]) {
  return (
    Math.max(0, ...orders.map((order) => Number(order.id.replace(/\D/g, "")))) +
    1
  )
}
