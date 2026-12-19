import { AS_OF, RANGES, type RangeKey } from "./data"

const DAY_MS = 86_400_000

const USD = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
})
const WHOLE = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 0,
})
const SHARE = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const SIGNED = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
})
const SHORT_DAY = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "UTC",
  month: "long",
  day: "numeric",
})
const FULL_DAY = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "UTC",
  year: "numeric",
  month: "long",
  day: "numeric",
})

/** "$412.4K" */
export const formatUsd = (value: number) => `${value.toLocaleString("zh-CN", { maximumFractionDigits: 1 })} 万`
/** "92%" */
export const formatUse = (ratio: number) => WHOLE.format(ratio)
/** "44.7%" */
export const formatShare = (ratio: number) => SHARE.format(ratio)
/** "+2.1%" */
export const formatChange = (ratio: number) => SIGNED.format(ratio)

/** Where a range starts: "Since Sep 16", with the year once it is not
 *  this one. */
export function formatSince(range: RangeKey) {
  const days = RANGES.find((option) => option.value === range)?.days ?? 30
  const first = AS_OF - (days - 1) * DAY_MS
  const crosses =
    new Date(first).getUTCFullYear() !== new Date(AS_OF).getUTCFullYear()
  return `自 ${(crosses ? FULL_DAY : SHORT_DAY).format(first)} 起`
}

/** The days a range covers: "Sep 16 to Oct 15, 2026", with the first year
 *  too when the range crosses one. */
export function formatSpan(range: RangeKey) {
  const days = RANGES.find((option) => option.value === range)?.days ?? 30
  const first = AS_OF - (days - 1) * DAY_MS
  const crosses =
    new Date(first).getUTCFullYear() !== new Date(AS_OF).getUTCFullYear()
  return `${(crosses ? FULL_DAY : SHORT_DAY).format(first)} 至 ${FULL_DAY.format(AS_OF)}`
}