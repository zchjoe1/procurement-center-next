// The KPI row's formatters, from ReUI solution-bookings-4: raw figures live
// in data.ts, and every display string is made here. US English and dollars,
// as on the rest of Margin's dashboard.

const USD = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
})

/** $134.9K, for a footer fact that has half a tile's width. */
const USD_COMPACT = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
})

/** $2.41M, cash read to the ten thousand. */
const USD_MILLIONS = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
})

const MONTH_YEAR = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
})

const LONG_MONTH_YEAR = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
})

export const formatMoney = (value: number) => USD.format(value)
export const formatCompactMoney = (value: number) => USD_COMPACT.format(value)
export const formatMillions = (value: number) => USD_MILLIONS.format(value)
const SHORT_MONTH = new Intl.DateTimeFormat("en-US", { month: "short" })

/** A footer fact's label for next month, as short as the block's "Tomorrow": Dec. */
export const formatShortMonth = (value: Date) => SHORT_MONTH.format(value)
/** The axis tick: Nov 2026. */
export const formatMonth = (value: Date) => MONTH_YEAR.format(value)
/** The tooltip's heading: November 2026. */
export const formatLongMonth = (value: Date) => LONG_MONTH_YEAR.format(value)

/** A delta with its sign, so a flat or falling figure never reads as growth. */
export const formatSigned = (value: number, format: (abs: number) => string) =>
  `${value > 0 ? "+" : value < 0 ? "-" : ""}${format(Math.abs(value))}`

/** One decimal, because the rates move by tenths of a point. */
export const formatPercent = (value: number) =>
  `${value.toFixed(1).replace(/\.0$/, "")}%`

/** Runway in months, to the tenth. */
export const formatMonths = (value: number) =>
  `${value.toFixed(1).replace(/\.0$/, "")} mo`

/**
 * 采购中心四卡的业务格式。吨/项保留整数，万元保留一位；和 ReUI 的美元
 * formatter 分开放，避免改坏模板原版示例页的读数。
 */
const COUNT = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 })
const WAN = new Intl.NumberFormat("zh-CN", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

export const formatTons = (value: number) => `${COUNT.format(value)} 吨`
export const formatTons1 = (value: number) =>
  `${new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 }).format(value)} 吨`
export const formatItems = (value: number) => `${COUNT.format(value)} 项`
export const formatWan = (value: number) => `¥${WAN.format(value)} 万`

/** KPI 卡上的中文月份，替代财务 demo 的 Nov 2026 / November 2026。 */
export const formatKpiMonth = (value: Date) =>
  `${value.getMonth() + 1}月${String(value.getFullYear()).slice(-2)}`
export const formatKpiLongMonth = (value: Date) =>
  `${value.getFullYear()}年${value.getMonth() + 1}月`
