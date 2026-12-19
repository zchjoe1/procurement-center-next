import * as z from "zod"

import { parseAmount } from "./format"
import type { InputTarget, SectionId } from "./rows"

/**
 * What the pro forma's inputs accept, as Zod schemas: the line form's
 * resolver reads them, and the grid's cells and the deal toolbar check a
 * commit against them, so a rule reads the same wherever it is typed. The
 * messages are the line form's own copy, each one sentence that says what to
 * do; the name limit sits well above the seeded lines (the longest is 17
 * characters).
 */

const NAME_MAX = 60

/** A line's name, in the form and in its Line Item cell. */
export const lineName = z
  .string()
  .trim()
  .min(1, "Name the line.")
  .max(NAME_MAX, `Keep the name under ${NAME_MAX} characters.`)

interface AmountRules {
  /** Cash and return lines may run below zero. */
  signed?: boolean
  /** A rate, typed in points: 3.5 is 3.5%, and 100 the most. */
  percent?: boolean
  /** A growth rate stops at 25%. */
  growth?: boolean
  /** A blank reads as zero: a cell opens empty on one. */
  blankIsZero?: boolean
}

/** An amount as typed ("4,680", "$4,680", "(320)", "3.5%"), read with
 *  parseAmount: dollars, or points for a rate. */
function amountText({
  signed = false,
  percent = false,
  growth = false,
  blankIsZero = false,
}: AmountRules) {
  return z.string().transform((text, ctx) => {
    const refuse = (message: string) => {
      ctx.addIssue({ code: "custom", message })
      return z.NEVER
    }
    if (blankIsZero && text.trim() === "") return 0
    const value = parseAmount(text)
    if (value === null || (value < 0 && !signed))
      return refuse(signed ? "Enter a number." : "Enter a positive number.")
    if (growth && value > 25) return refuse("Keep growth at 25% or less.")
    if (percent && value > 100) return refuse("Keep it at 100% or less.")
    return value
  })
}

/** A line's amount reads as a rate on a share-of-subscriptions basis, and
 *  on the growth and churn rows. */
export const isRateLine = (basis: string | null, kind?: InputTarget["kind"]) =>
  basis === "rent" || kind === "growth" || kind === "vacancy"

/** A line form's amount, by its section, basis and row: a rate leaves as a
 *  fraction. */
function lineAmount(
  { section, basis }: { section: SectionId; basis: string | null },
  kind?: InputTarget["kind"]
) {
  const percent = isRateLine(basis, kind)
  return amountText({
    signed: section === "cash" || section === "returns",
    percent,
    growth: kind === "growth",
  }).transform((value) => (percent ? value / 100 : value))
}

/**
 * The line form: a new line's or a saved one's. A fixed line keeps its name,
 * so only a line that renames checks one; the amount's rules follow the
 * section and basis picked, so they are checked on the whole form.
 */
export function lineFormSchema(line: {
  namable: boolean
  kind?: InputTarget["kind"]
}) {
  return z
    .object({
      section: z.enum([
        "growth",
        "revenue",
        "expense",
        "noi",
        "cash",
        "returns",
      ]) satisfies z.ZodType<SectionId>,
      label: line.namable ? lineName : z.string().trim(),
      basis: z.string().nullable(),
      amount: z.string(),
    })
    .superRefine((values, ctx) => {
      const amount = lineAmount(values, line.kind).safeParse(values.amount)
      if (!amount.success)
        ctx.addIssue({
          code: "custom",
          message: amount.error.issues[0].message,
          path: ["amount"],
        })
    })
    .transform((values) => ({
      ...values,
      amount: lineAmount(values, line.kind).parse(values.amount),
    }))
}

/** What a Monthly cell takes, by its row: the line form's amount rules, a
 *  blank as zero, a rate leaving as a fraction. */
export function monthlyCell(row: {
  monthlyUnit: "amount" | "percent"
  input?: InputTarget
}) {
  const kind = row.input?.kind
  const percent = row.monthlyUnit === "percent"
  return amountText({
    signed: kind === "cash" || kind === "return",
    percent,
    growth: kind === "growth",
    blankIsZero: true,
  }).transform((value) => (percent ? value / 100 : value))
}

/** The deal toolbar's fields, as typed: dollars, a rate in points that
 *  leaves as a fraction, and a loan term in whole years. */
export const DEAL_FIELDS = {
  money: amountText({}),
  percent: amountText({ percent: true }).transform((value) => value / 100),
  years: amountText({})
    .transform(Math.round)
    .refine(
      (years) => years >= 1 && years <= 40,
      "Keep the term between 1 and 40 years."
    ),
} satisfies Record<string, z.ZodType<number, string>>

/** Why a commit is refused: the schema's first message, or null when the
 *  text passes. */
export function refusalOf(schema: z.ZodType<unknown, string>, text: string) {
  const result = schema.safeParse(text)
  return result.success ? null : result.error.issues[0].message
}
