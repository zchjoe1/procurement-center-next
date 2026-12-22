/**
 * 格式化：放在模块作用域，服务端与客户端打印出同样的字符串。
 * 日期一律按 UTC 读，时区不会把刻度挪偏一天。
 */
import { type MetricKey } from "./data"

const INTEGER = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 })
const COMPACT = new Intl.NumberFormat("zh-CN", {
  notation: "compact",
  maximumFractionDigits: 1,
})
const PERCENT = new Intl.NumberFormat("zh-CN", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
})
const SHORT_DAY = new Intl.DateTimeFormat("zh-CN", {
  month: "long",
  day: "numeric",
  timeZone: "UTC",
})
const LONG_DAY = new Intl.DateTimeFormat("zh-CN", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
})
const FULL_DAY = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
})
const MONTH = new Intl.DateTimeFormat("zh-CN", {
  month: "numeric",
  timeZone: "UTC",
})

/** 原 demo 的金额按美元；接真数据时传「万元」。 */
export type ValueUnit = "$" | "万元"

/** 某一天/某一月的准确数值："1,284"、"$4,812"、"142 毫秒"。 */
export function formatValue(metric: MetricKey, value: number, unit: ValueUnit = "$") {
  if (metric === "revenue")
    return unit === "万元" ? `${INTEGER.format(value)} 万元` : `$${INTEGER.format(value)}`
  if (metric === "latency") return `${INTEGER.format(value)} 毫秒`
  return INTEGER.format(value)
}

/** 卡片头数字："11,323"、"$541.4K"、"147 毫秒"。真数据金额不缩写。 */
export function formatHeadline(metric: MetricKey, value: number, unit: ValueUnit = "$") {
  if (metric === "revenue")
    return unit === "万元" ? `${INTEGER.format(value)} 万元` : `$${COMPACT.format(value)}`
  return formatValue(metric, value, unit)
}

/** 纵轴刻度："120"、"$4万"、"1.3万"、"1.2亿"、"150"。万元口径上万再进一位，避免「1.3万万」。 */
export function formatAxis(metric: MetricKey, value: number, unit: ValueUnit = "$") {
  if (metric === "revenue") {
    if (unit === "万元") {
      if (value >= 10000) return `${COMPACT.format(value / 10000)}亿`
      return `${COMPACT.format(value)}万`
    }
    return `$${COMPACT.format(value)}`
  }
  return COMPACT.format(value)
}

/**
 * 月度 X 轴刻度抽稀：每格至少 minGap，放不下就从最新一月往前等间隔取（保留最新一月）。
 * 例：12 个月在 ~290px 绘图区里相邻标签只差 22px 会叠字 → 取 2/4/6/8/10/12 月。
 */
export function thinTicks(ticks: number[], width: number, minGap = 30) {
  if (ticks.length <= 1 || width <= 0) return ticks
  const step = Math.ceil(((ticks.length - 1) * minGap) / width)
  if (step <= 1) return ticks
  return ticks.filter((_, index) => (ticks.length - 1 - index) % step === 0)
}

/** "+24.9%"、"-10.4%" */
export const formatChange = (ratio: number) => PERCENT.format(ratio)

/** "6月12日" */
export const formatDay = (day: number) => SHORT_DAY.format(day)

/** 月度 X 轴刻度："6月" */
export const formatMonth = (day: number) => MONTH.format(day)

/** "星期二, 6月12日" */
export const formatLongDay = (day: number) => LONG_DAY.format(day)

/** "2026年6月30日" */
export const formatFullDay = (day: number) => FULL_DAY.format(day)

/** "6月1日 至 6月30日" */
export const formatSpan = (from: number, to: number) =>
  `${formatDay(from)} 至 ${formatDay(to)}`
