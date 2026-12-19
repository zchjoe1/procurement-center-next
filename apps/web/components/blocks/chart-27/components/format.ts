import { rangeOf } from "./breakdown"
import { AS_OF, type RangeKey } from "./data"

const DAY_MS = 86_400_000

const COUNT = new Intl.NumberFormat("en-US")
const COMPACT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
})
const SHARE = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const SIGNED_SHARE = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
})
const SIGNED_COUNT = new Intl.NumberFormat("en-US", {
  signDisplay: "exceptZero",
})
const POINTS = new Intl.NumberFormat("en-US", {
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

/** "121,380" */
export const formatCount = (value: number) => COUNT.format(value)
/** "121.4K" */
export const formatCompact = (value: number) => COMPACT.format(value)
/** "59.1%" */
export const formatShare = (ratio: number) => SHARE.format(ratio)
/** "+4.6%" */
export const formatSignedShare = (ratio: number) => SIGNED_SHARE.format(ratio)
/** "+9,000" / "-123" */
export const formatSignedCount = (value: number) => SIGNED_COUNT.format(value)
/** A gap between two shares in percentage points: "+0.7 pts" */
export const formatPoints = (gap: number) => `${POINTS.format(gap * 100)} pts`

/** The days a range covers: "9月16日 至 2026年10月15日". */
export function formatSpan(range: RangeKey) {
  const first = AS_OF - (rangeOf(range).days - 1) * DAY_MS
  return `${SHORT_DAY.format(first)} 至 ${FULL_DAY.format(AS_OF)}`
}