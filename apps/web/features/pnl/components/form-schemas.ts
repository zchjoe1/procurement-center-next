import * as z from "zod"

import { isOwner, MONTHS, type Confidence, type SectionId } from "./data"
import { parseAmount } from "./format"

/**
 * What the statement's forms accept, as Zod schemas: the line form, the note
 * form and the name typed into a new line's row. The messages are the forms'
 * own copy, each one sentence that says what to do; the limits sit well above
 * anything the seed holds (the longest line name is 19 characters, the
 * longest note 88).
 */

const NAME_MAX = 60
const NOTE_MAX = 500
/** The grid's own cell editor refuses a month past this, in $k. */
const AMOUNT_MAX = 99999

/** A line's name, in the form and in its row. */
export const lineName = z
  .string()
  .trim()
  .min(1, "Name the line.")
  .max(NAME_MAX, `Keep the name under ${NAME_MAX} characters.`)

/** An open month, typed in $k: "4,380", "$412" or "412k" read as numbers. */
const forecastAmount = z
  .string()
  .refine((raw) => {
    const value = parseAmount(raw)
    return value !== null && value >= 0
  }, "Enter $k, 0 or more.")
  .refine(
    (raw) => (parseAmount(raw) ?? 0) <= AMOUNT_MAX,
    `Enter $k up to ${AMOUNT_MAX.toLocaleString("en-US")}.`
  )

const section = z.enum([
  "revenue",
  "cogs",
  "fulfilment",
  "marketing",
  "opex",
]) satisfies z.ZodType<SectionId>

const confidence = z.enum([
  "high",
  "medium",
  "low",
]) satisfies z.ZodType<Confidence>

export const lineSchema = z.object({
  label: lineName,
  section,
  ownerId: z.string().refine(isOwner, "Pick an owner."),
  contra: z.boolean(),
  /** October, November and December, as typed. */
  m9: forecastAmount,
  m10: forecastAmount,
  m11: forecastAmount,
  confidence,
})

export const noteSchema = z.object({
  month: z
    .string()
    .refine((value) => MONTHS[Number(value)] !== undefined, "Pick a month."),
  text: z
    .string()
    .trim()
    .min(1, "Write what moved the month.")
    .max(NOTE_MAX, `Keep the note under ${NOTE_MAX} characters.`),
})

export type LineFormValues = z.infer<typeof lineSchema>
export type NoteFormValues = z.infer<typeof noteSchema>

/** A typed month as whole $k; call it on a value the schema accepted. */
export const amountOf = (raw: string) => Math.round(parseAmount(raw) ?? 0)
