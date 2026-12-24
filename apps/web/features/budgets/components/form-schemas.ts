import * as z from "zod"

import {
  IN_HOUSE_IDS,
  LINE_STATUS_IDS,
  VENDOR_IDS,
  WORKSTREAM_IDS,
  type Amounts,
  type PersonId,
  type Unit,
} from "./data"
import { formatMoney } from "./format"

/**
 * What the budget's forms accept, as Zod schemas their React Hook Form
 * resolvers read: a line's form, the Update Forecast popover and a line's
 * decision. The messages are the forms' own copy, each one sentence that says
 * what to do. The text limits are the ones the fields always had (the longest
 * seeded line name is 19 characters, the longest change note 71); the number
 * limits are the steppers' bounds. The steppers still stop there, and a
 * figure typed past one stays as typed (allowOutOfRange) for these to refuse
 * out loud, where it used to be clamped on blur.
 */

const NAME_MAX = 40
const REASON_MAX = 80
const NOTE_MAX = 240

/** The most each part of a plan takes. */
export const AMOUNT_MAX = {
  hours: 9999,
  rate: 999,
  qty: 999,
  price: 99999,
  fixed: 999999,
} as const

const count = (max: number) =>
  z
    .number()
    .min(0, "请输入 0 或更大的数。")
    .max(max, `请输入不超过 ${max.toLocaleString("en-US")} 的数。`)

const money = (max: number) =>
  z
    .number()
    .min(0, "请输入 0 或更大的数。")
    .max(max, `请输入不超过 ${formatMoney(max)} 的金额。`)

/** Shown under the budget; it lands on Hours, the first of the three. */
export const PARTS_MESSAGE = "请填写工时、数量或固定费用。"

export const lineSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "请填写明细名称。")
      .max(NAME_MAX, `名称请控制在 ${NAME_MAX} 字以内。`),
    workstream: z.enum(WORKSTREAM_IDS),
    vendorId: z.enum(VENDOR_IDS),
    ownerId: z
      .custom<PersonId>((value) => IN_HOUSE_IDS.some((id) => id === value))
      .nullable(),
    status: z.enum(LINE_STATUS_IDS),
    /** ISO days, picked on a calendar. */
    start: z.string(),
    end: z.string(),
    /** A part not typed yet is null. */
    hours: count(AMOUNT_MAX.hours).nullable(),
    rate: money(AMOUNT_MAX.rate).nullable(),
    qty: count(AMOUNT_MAX.qty).nullable(),
    unit: z.enum(["mo", "seats"]) satisfies z.ZodType<Unit>,
    price: money(AMOUNT_MAX.price).nullable(),
    fixed: money(AMOUNT_MAX.fixed).nullable(),
  })
  .superRefine((values, ctx) => {
    if (values.vendorId === "inhouse" && !values.ownerId)
      ctx.addIssue({
        code: "custom",
        path: ["ownerId"],
        message: "请选择经办人。",
      })
    if (!values.hours && !values.qty && !values.fixed)
      ctx.addIssue({ code: "custom", path: ["hours"], message: PARTS_MESSAGE })
    if (values.hours && !values.rate)
      ctx.addIssue({
        code: "custom",
        path: ["rate"],
        message: "请填写工时单价。",
      })
    if (values.qty && !values.price)
      ctx.addIssue({
        code: "custom",
        path: ["price"],
        message: "请填写单价。",
      })
    if (values.end < values.start)
      ctx.addIssue({
        code: "custom",
        path: ["end"],
        message: "结束日期不能早于开始日期。",
      })
  })

/** What is still to come, part by part: the popover and a decision share it. */
const left = z.object({
  hours: count(AMOUNT_MAX.hours),
  qty: count(AMOUNT_MAX.qty),
  fixed: money(AMOUNT_MAX.fixed),
}) satisfies z.ZodType<Amounts>

export const forecastSchema = z.object({
  left,
  reason: z
    .string()
    .trim()
    .max(REASON_MAX, `原因请控制在 ${REASON_MAX} 字以内。`),
})

const sameAmounts = (a: Amounts, b: Amounts) =>
  a.hours === b.hours && a.qty === b.qty && a.fixed === b.fixed

/**
 * A line's decision, read against the line: Cover needs the contingency to
 * hold the overrun, Adjust a change to what is left, and Cover or Hold a note
 * for the change log. A line with no decision to make has none to save.
 */
export function decisionSchemaFor({
  shortfall,
  reserve,
  current,
}: {
  shortfall: number
  reserve: number
  /** What is left now. */
  current: Amounts
}) {
  return z
    .object({
      decision: z.enum(["move", "adjust", "hold"]).nullable(),
      left,
      note: z
        .string()
        .trim()
        .max(NOTE_MAX, `备注请控制在 ${NOTE_MAX} 字以内。`),
    })
    .superRefine((values, ctx) => {
      if (values.decision === "move" && shortfall > 0 && shortfall > reserve)
        ctx.addIssue({
          code: "custom",
          path: ["decision"],
          message: `预备费剩余 ${formatMoney(reserve)}，不足以覆盖 ${formatMoney(shortfall)}。`,
        })
      if (values.decision === "adjust" && sameAmounts(values.left, current))
        ctx.addIssue({
          code: "custom",
          path: ["left"],
          message: "请先修改剩余量。",
        })
      if (
        (values.decision === "move" || values.decision === "hold") &&
        !values.note
      )
        ctx.addIssue({
          code: "custom",
          path: ["note"],
          message: "请填写变更原因，将记入变更日志。",
        })
    })
}

export type LineValues = z.infer<typeof lineSchema>
export type ForecastValues = z.infer<typeof forecastSchema>
export type DecisionValues = z.infer<ReturnType<typeof decisionSchemaFor>>
