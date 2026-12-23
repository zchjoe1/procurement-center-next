import {
  BOOKED_THROUGH,
  CHART_MONTHS,
  DEFAULT_MONTH,
  OPEN_FORECAST,
  OPEN_MONTH,
  RANGES,
  REVENUE,
  REVENUE_PLANS,
  SYNCED_AT,
  type ChartMonth,
  type ChartSource,
  type PlanFilter,
  type RevenuePlan,
} from "./data"

export interface MonthPoint {
  month: ChartMonth
  value: number
  /** Each plan's slice of `value`, in `source.plans` order; filtered out plans hold 0. */
  parts: number[]
  /** The open month only: where it is expected to close. */
  forecast: number | undefined
  /** Change against the prior month, using the forecast for the open month. */
  growth: number | undefined
  /** 真数据路径：与去年同月合计相比的变化；demo 路径没有。 */
  yoy: number | undefined
}

interface MixRow {
  plan: RevenuePlan
  value: number
  share: number
}

/** demo 路径的缺省数据源；不传 source 的调用方看到的输出与原来一致。 */
export const DEMO_SOURCE: ChartSource = {
  plans: REVENUE_PLANS,
  months: [...CHART_MONTHS],
  revenue: REVENUE,
  forecast: OPEN_FORECAST,
  prev: {},
  openMonth: OPEN_MONTH,
  defaultMonth: DEFAULT_MONTH,
  bookedThrough: BOOKED_THROUGH,
  syncedAt: SYNCED_AT,
  locale: "en",
  ranges: RANGES,
}

const monthIndex = (month: ChartMonth, source: ChartSource) =>
  source.months.indexOf(month)

/** The month before, or undefined for the first one charted. */
export function priorOf(
  month: ChartMonth,
  source: ChartSource = DEMO_SOURCE
): ChartMonth | undefined {
  return source.months[monthIndex(month, source) - 1]
}

function valueOf(filter: PlanFilter, index: number, source: ChartSource) {
  if (filter !== "all") return source.revenue[filter]?.[index] ?? 0
  return source.plans.reduce(
    (sum, plan) => sum + (source.revenue[plan.id]?.[index] ?? 0),
    0
  )
}

function forecastOf(filter: PlanFilter, source: ChartSource) {
  if (filter !== "all") return source.forecast[filter] ?? 0
  return source.plans.reduce((sum, plan) => sum + (source.forecast[plan.id] ?? 0), 0)
}

export function seriesOf(
  filter: PlanFilter,
  source: ChartSource = DEMO_SOURCE
): MonthPoint[] {
  return source.months.map((month, index) => {
    const value = valueOf(filter, index, source)
    const parts = source.plans.map((plan) =>
      filter === "all" || filter === plan.id
        ? source.revenue[plan.id]?.[index] ?? 0
        : 0
    )
    const forecast =
      source.openMonth !== null && month === source.openMonth
        ? forecastOf(filter, source)
        : undefined
    const prior = index > 0 ? valueOf(filter, index - 1, source) : undefined
    const growth =
      prior === undefined ? undefined : ((forecast ?? value) - prior) / prior
    const lastYear = source.prev[month]
    const yoy = lastYear ? (value - lastYear) / lastYear : undefined
    return { month, value, parts, forecast, growth, yoy }
  })
}

export function mixOf(month: ChartMonth, source: ChartSource = DEMO_SOURCE): MixRow[] {
  const index = monthIndex(month, source)
  if (index < 0) return []
  const total = valueOf("all", index, source)
  return source.plans
    .map((plan) => {
      const value = source.revenue[plan.id]?.[index] ?? 0
      return { plan, value, share: total > 0 ? value / total : 0 }
    })
    .sort((a, b) => b.value - a.value)
}

/** Compound growth across the closed months; one closed month has none. */
export function cagrOf(series: MonthPoint[]) {
  const closed = series.filter((point) => point.forecast === undefined)
  if (closed.length < 2) return undefined
  const first = closed[0].value
  const last = closed[closed.length - 1].value
  return (last / first) ** (1 / (closed.length - 1)) - 1
}

/** A 1, 2, 2.5 or 5 step that splits the tallest column into four ticks. */
export function scaleOf(series: MonthPoint[]) {
  const peak = Math.max(
    0,
    ...series.map((point) => Math.max(point.value, point.forecast ?? 0))
  )
  if (peak <= 0) return { max: 1, ticks: [0] }
  const rough = peak / 4
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const step =
    ([1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= rough) ?? 10) *
    magnitude
  const max = step * Math.ceil(peak / step)
  const ticks = Array.from(
    { length: Math.round(max / step) + 1 },
    (_, index) => index * step
  )
  return { max, ticks }
}

/**
 * @param plain 只用于 Y 轴刻度：单位「万元」已在卡片脚注说明，刻度只给数字，
 *   避免 `80,000万` 这种长串在窄刻度列里折成两行。默认 false，KPI/tooltip
 *   等其它调用方读数不变。
 */
export function formatMoney(
  value: number,
  source: ChartSource = DEMO_SOURCE,
  plain = false
) {
  // 真数据已经是万元整数，直接带单位；demo 的美元缩写保持原样。
  if (source.locale === "zh") {
    const digits = new Intl.NumberFormat("zh-CN", {
      maximumFractionDigits: 1,
    }).format(value)
    return plain ? digits : `${digits}万`
  }
  if (value >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(value >= 10_000_000 ? 1 : 2).replace(/\.?0+$/, "")}M`
  }
  if (value >= 1_000) return `$${Math.round(value / 1_000)}K`
  return `$${Math.round(value)}`
}

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`))
}

// A chart month is an ISO year and month, read as UTC so the label never
// shifts with the viewer's zone.
const MONTH_NAME = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
})

const MONTH_AND_YEAR = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

/** "Jun" / "6月": the axis, the stats and every sentence about a month. */
export function formatMonth(
  month: ChartMonth,
  source: ChartSource = DEMO_SOURCE
) {
  if (source.granularity === "year") return `${month}年`
  if (source.locale === "zh") return `${Number(month.slice(5))}月`
  return MONTH_NAME.format(new Date(`${month}-01T00:00:00Z`))
}

/** 横轴刻度专用：年模式只给年份数字（12 根柱放得下），其余同 formatMonth。 */
export function formatAxis(
  month: ChartMonth,
  source: ChartSource = DEMO_SOURCE
) {
  if (source.granularity === "year") return month
  return formatMonth(month, source)
}

/** "Jun 2026" / "2026年6月": the exports, which leave the chart's context. */
function formatMonthAndYear(month: ChartMonth, source: ChartSource) {
  if (source.granularity === "year") return `${month}年`
  if (source.locale === "zh") return `${month.slice(0, 4)}年${Number(month.slice(5))}月`
  return MONTH_AND_YEAR.format(new Date(`${month}-01T00:00:00Z`))
}

export function formatPercent(value: number, signed = false) {
  const text = `${(Math.abs(value) * 100).toFixed(1)}%`
  if (!signed) return text
  return `${value < 0 ? "-" : "+"}${text}`
}

/** Every plan per month for the months in view, as CSV or tab-separated text. */
export function tableOf(
  months: ChartMonth[],
  delimiter: "," | "\t",
  source: ChartSource = DEMO_SOURCE
) {
  const zh = source.locale === "zh"
  const header = [
    zh ? (source.granularity === "year" ? "年份" : "月份") : "Month",
    ...source.plans.map((plan) => plan.name),
    zh ? "合计" : "Total",
  ]
  const rows = months.map((month) => {
    const index = monthIndex(month, source)
    const label = formatMonthAndYear(month, source)
    return [
      month === source.openMonth
        ? `${label}${zh ? " 至今" : " MTD"}`
        : label,
      ...source.plans.map((plan) => `${source.revenue[plan.id]?.[index] ?? 0}`),
      `${valueOf("all", index, source)}`,
    ]
  })
  return [header, ...rows].map((row) => row.join(delimiter)).join("\n")
}

export function summaryOf(
  series: MonthPoint[],
  subject: string,
  source: ChartSource = DEMO_SOURCE
) {
  const zh = source.locale === "zh"
  if (zh) {
    const latest = series[series.length - 1]
    if (!latest) return subject
    const period = source.granularity === "year" ? "较上年" : "较去年同月"
    const yoy =
      latest.yoy === undefined ? "" : `，${period} ${formatPercent(latest.yoy, true)}`
    return `${subject}：${formatMonth(latest.month, source)}采购额 ${formatMoney(latest.value, source)}${yoy}`
  }
  const closed = series.filter((point) => point.forecast === undefined)
  const latest = closed[closed.length - 1]
  if (!latest) return subject
  const open = series.find((point) => point.forecast !== undefined)
  const outlook = open?.forecast
    ? ` ${formatMonth(open.month)} is forecast at ${formatMoney(open.forecast)}.`
    : ""
  const cagr = cagrOf(series)
  const trend =
    cagr === undefined
      ? ""
      : `, ${formatPercent(cagr, true)} a month since ${formatMonth(series[0].month)}`
  return `${subject}: ${formatMoney(latest.value)} in ${formatMonth(latest.month)}${trend}.${outlook}`
}
