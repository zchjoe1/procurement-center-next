import { FISCAL_YEAR, monthName, type Period } from "./data"

const TONS = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 })

/**
 * 本块的口径是**吨**（库存量），不是美元。
 * ⛔ 函数名带 Tons 是刻意的：block 原版叫 formatUsd，改名是为了让后来的人
 * 一眼看出这里已经是吨位，不会顺手按金额改回去。
 */
export function formatTons(tons: number) {
  const sign = tons < 0 ? "-" : ""
  return `${sign}${TONS.format(Math.abs(tons))} 吨`
}

/** 轴刻度只给数字，单位在图例与标题里说明，不必每格都带「吨」。 */
export const formatAxis = (tons: number) => TONS.format(tons)

const percent = (signDisplay: "auto" | "exceptZero") =>
  new Intl.NumberFormat("zh-CN", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay,
  })
const PERCENT = percent("auto")
const PERCENT_SIGNED = percent("exceptZero")

export const formatPercent = (ratio: number, signed = false) =>
  (signed ? PERCENT_SIGNED : PERCENT).format(ratio)

/** 与目标的差距，按百分点："+4.3 个百分点"，无符号时 "0.8 个百分点"。 */
export const formatPoints = (ratio: number, signed = true) =>
  `${formatPercent(ratio, signed).replace("%", "")} 个百分点`

const STAMP = new Intl.DateTimeFormat("zh-CN", {
  month: "numeric",
  day: "numeric",
  timeZone: "UTC",
})
const LONG_MONTH = new Intl.DateTimeFormat("zh-CN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})

/** 快照日："11月27日"。 */
export const formatStamp = (time: number) => STAMP.format(time)

const ENTRY = new Intl.NumberFormat("zh-CN", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

/** 一条库存变动，按方向带符号："+18.4 吨"。 */
export const formatEntry = (tons: number) =>
  `${tons < 0 ? "-" : "+"}${ENTRY.format(Math.abs(tons))} 吨`

/** "1月到9月"：按月份索引描述一段区间。 */
export const monthSpan = (first: number, last: number) =>
  `${monthName(first)}到${monthName(last)}`

/** 提示框标题："2026年3月" 或 "2026年Q1"。 */
export const periodTitle = (period: Period) =>
  period.title ??
  (period.months === 1
    ? LONG_MONTH.format(Date.UTC(FISCAL_YEAR, period.start, 1))
    : `${FISCAL_YEAR}年${period.key}`)
