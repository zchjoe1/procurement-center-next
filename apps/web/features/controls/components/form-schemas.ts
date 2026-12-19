import { flattenFilterRules } from "@/components/reui/filters/filters-query"
import { type FilterQuery } from "@/components/reui/filters/filters-types"
import * as z from "zod"

import {
  isCountryCode,
  isHttpMethod,
  isManagedListId,
  isServiceId,
  THREAT_LABEL,
  type ExpiryOption,
  type PayeeListId,
  type RuleAction,
  type RulePlacement,
  type ThreatSignal,
} from "./data"
import { conditionCount, parseRange } from "./firewall-engine"

/**
 * What the console's forms accept, as Zod schemas their React Hook Form
 * resolvers read: the rule form, the payee list's add form and an entry's
 * form. The messages are the forms' own copy, each one sentence that says
 * what to do; the limits sit well above anything the seeded records hold
 * (the longest rule name is 23 characters, the longest note 39).
 */

const NAME_MAX = 60
const TEXT_MAX = 120

const list = z.enum(["blocklist", "allowlist"]) satisfies z.ZodType<PayeeListId>
const expiry = z.enum([
  "never",
  "1h",
  "24h",
  "7d",
]) satisfies z.ZodType<ExpiryOption>
/** A form on a record that already expires offers "As set" first. */
const expiryOrCurrent = z.enum(["current", "never", "1h", "24h", "7d"])

const note = z
  .string()
  .trim()
  .max(TEXT_MAX, `Keep the note under ${TEXT_MAX} characters.`)

/** The add form: a note is optional there, and a blank one is saved as
 *  "Added from the console", the block's behaviour. */
export const addEntrySchema = z.object({
  list,
  payee: z.string().min(1, "Pick a payee."),
  note,
  expiry,
})

/** An entry's form: the note is what its row and menu show, and an edit has
 *  nothing to fall back on, so it is required. */
export const editEntrySchema = z.object({
  list,
  note: note.min(1, "Say why it is listed."),
  expiry: expiryOrCurrent,
})

/** A complete condition has a field, an operator and a value; a rule needs
 *  one, and none left half-built. */
const query = z.custom<FilterQuery>().superRefine((value, ctx) => {
  const total = flattenFilterRules(value).length
  const complete = conditionCount(value)
  if (complete === 0) {
    ctx.addIssue({
      code: "custom",
      message: "Add at least one complete condition.",
    })
  } else if (complete < total) {
    ctx.addIssue({
      code: "custom",
      message: "Finish or remove the unfinished condition.",
    })
  }
})

export const ruleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name the rule.")
    .max(NAME_MAX, `Keep the name under ${NAME_MAX} characters.`),
  description: z
    .string()
    .trim()
    .max(TEXT_MAX, `Keep the description under ${TEXT_MAX} characters.`),
  action: z.enum([
    "block",
    "challenge",
    "allow",
    "log",
  ]) satisfies z.ZodType<RuleAction>,
  query,
  enabled: z.boolean(),
  expiry: expiryOrCurrent,
  placement: z.enum(["top", "bottom"]) satisfies z.ZodType<RulePlacement>,
})

/** A whole number typed into a number field, kept as text while typed. */
const wholeIn = (low: number, high: number, message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, message)
    .transform(Number)
    .pipe(z.number().min(low, message).max(high, message))

/** Test Action: one action to judge. It judges as it is typed, so it
 *  validates on every change; the verdict waits for valid values. */
export const simulatorSchema = z.object({
  ip: z.string().superRefine((value, ctx) => {
    const check = parseRange(value)
    if (!check.ok) ctx.addIssue({ code: "custom", message: check.error })
    else if (check.range.prefix !== 32) {
      ctx.addIssue({
        code: "custom",
        message: "Test one address, not a range.",
      })
    }
  }),
  country: z.string().refine(isCountryCode, "Pick a country."),
  asn: z.number(),
  method: z.string().refine(isHttpMethod, "Pick a type."),
  path: z
    .string()
    .trim()
    .min(1, "Enter the action, as in payment_run.release.")
    .max(TEXT_MAX, `Keep the action under ${TEXT_MAX} characters.`),
  service: z.string().refine(isServiceId, "Pick an entity."),
  userAgent: z
    .string()
    .trim()
    .min(1, "Enter the client.")
    .max(200, "Keep the client under 200 characters."),
  botScore: wholeIn(1, 99, "Enter a trust score from 1 to 99."),
  rate: wholeIn(0, 2_000_000, "Enter an amount from $0 to $2,000,000."),
  payee: z.string().nullable(),
  lists: z.array(z.string().refine(isManagedListId)),
  threats: z.array(
    z.string().refine((value): value is ThreatSignal => value in THREAT_LABEL)
  ),
})

export type AddEntryValues = z.infer<typeof addEntrySchema>
export type EditEntryValues = z.infer<typeof editEntrySchema>
export type RuleValues = z.infer<typeof ruleSchema>
export type SimulatorInput = z.input<typeof simulatorSchema>
