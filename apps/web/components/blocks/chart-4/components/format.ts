/** 金额单位是「万元」：采购分析的金额口径，不是美元。 */
const CN = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 })
const CN_SIGNED = new Intl.NumberFormat("zh-CN", {
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
})
const PERCENT = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const PERCENT_SIGNED = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
})

/** "24,848 万" */
export const formatUsd = (value: number) => `${CN.format(value)} 万`
/** "+312 万", "-88 万" */
export const formatSignedUsd = (value: number) => `${CN_SIGNED.format(value)} 万`
/** 纵轴："25,000" */
export const formatAxis = (value: number) => CN.format(value)
/** "+1.26%" */
export const formatSignedPercent = (ratio: number) =>
  PERCENT_SIGNED.format(ratio)
/** "1.26%" */
export const formatPercent = (ratio: number) => PERCENT.format(ratio)
/** A gap in percentage points: "+2.13 pts" */
export const formatPoints = (ratio: number) =>
  `${PERCENT_SIGNED.format(ratio).replace("%", "")} pts`

const dateFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("zh-CN", { timeZone: "UTC", ...options })

const SHORT_DAY = dateFormat({ month: "short", day: "numeric" })
const SHORT_MONTH = dateFormat({ month: "short" })
const FULL_DAY = dateFormat({ month: "short", day: "numeric", year: "numeric" })
const WEEKDAY = dateFormat({
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
})

/** "Oct 2" */
export const formatDay = (time: number) => SHORT_DAY.format(time)
/** "Oct" */
export const formatMonth = (time: number) => SHORT_MONTH.format(time)
/** "Oct 16, 2026" */
export const formatFullDay = (time: number) => FULL_DAY.format(time)
/** "Fri, Oct 16, 2026" */
export const formatWeekday = (time: number) => WEEKDAY.format(time)