import { UNITS, type Unit } from "./data"

const MONEY = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
})

const COUNT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })

/** A true minus, the width of a plus, so signed figures line up. */
const MINUS = "−"

export const formatMoney = (value: number) => MONEY.format(Math.abs(value))

export const formatCount = (value: number) => COUNT.format(value)

/** "+$740", "−$5,280" or "$0". */
export function formatSigned(value: number) {
  if (value === 0) return MONEY.format(0)
  return `${value > 0 ? "+" : MINUS}${MONEY.format(Math.abs(value))}`
}

/** "+32", "−4" for a change in hours or units. */
export const formatChange = (value: number) =>
  `${value > 0 ? "+" : MINUS}${COUNT.format(Math.abs(value))}`

export const formatHours = (hours: number) => `${COUNT.format(hours)} h`

export const formatRate = (rate: number) => `${MONEY.format(rate)}/h`

/** "6 mo", "25 seats". */
export const formatQty = (qty: number, unit: Unit) =>
  `${COUNT.format(qty)} ${UNITS[unit].short}`

export const plural = (count: number, word: string, many = `${word}s`) =>
  `${COUNT.format(count)} ${count === 1 ? word : many}`

// ── Dates ──

const SHORT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})

const LONG = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

const MONTH = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

/** ISO day to a UTC date, so formatting never shifts a day. */
export const dateOf = (day: string) => new Date(`${day}T00:00:00Z`)

export const isoOf = (date: Date) => date.toISOString().slice(0, 10)

/** "Oct 28" in the demo year, "Jan 22, 2027" outside it. */
export const formatDay = (day: string) =>
  day.startsWith("2026") ? SHORT.format(dateOf(day)) : LONG.format(dateOf(day))

export const formatMonth = (day: string) => MONTH.format(dateOf(day))

const SHORT_ANY = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})

const MONTH_ONLY = new Intl.DateTimeFormat("zh-CN", {
  month: "numeric",
  timeZone: "UTC",
})

/** "Jan 22" whatever the year, where the year is plain from the axis. */
export const formatShort = (day: string) => SHORT_ANY.format(dateOf(day))

/** 表头月列："8月" "10月"。⛔ zh-CN 的 month:"numeric" 自带「月」字，
 *  不要在外面再加一个（会变 "8月月"）；宽度已比 "Oct" 大一倍，所以
 *  ScheduleHeader 里隔一个才印，否则 7 个刻度在 ~100px 内会互相压住。 */
export const formatMonthShort = (day: string) => MONTH_ONLY.format(dateOf(day))

/** "$12k" for chart axes; under a thousand stays whole. */
export const formatK = (value: number) =>
  Math.abs(value) < 1000
    ? MONEY.format(value)
    : `${MONEY.format(Math.round(value / 1000))}k`
