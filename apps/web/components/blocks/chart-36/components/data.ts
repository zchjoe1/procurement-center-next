import { type ChartConfig } from "@/components/ui/chart"

export const FISCAL_YEAR = 2026
/** The month posting when the feed opens; every month before it is closed. */
export const OPEN_MONTH = 10
/** The fixed demo moment the live feed opens on. */
export const AS_OF = Date.UTC(2026, 10, 27, 9, 41)
/** The safety-stock coverage the plan commits to: 80% of materials above it. */
export const TARGET_MARGIN = 0.8
/** The share of a month's snapshot taken on the 1st: month-open balances
 *  carried in. The rest is collected evenly across the month. */
export const ACCRUED = 0.3

/**
 * Two series, named for the ReUI block's own field names.
 *
 * ⛔ 字段名沿用 block 的 `revenue` / `expenses`（改名会牵动十余个文件，
 * 得不偿失），但本中心的口径是：
 * - `revenue` → 原材料库存，单位**吨**（时点快照，非累计流量）
 * - `expenses` → 产品库存，单位**吨**
 * 柱高即存量高低，不是本期发生额。新增第三序列请改 CHART_CONFIG + 此处。
 */
export type Figures = { revenue: number; expenses: number }

/** 逐月库存快照（吨）：1–2 月年初低位，3 月起备料爬升，年末冲量后回落。 */
// prettier-ignore
export const MONTHS: Figures[] = [
  { revenue: 9200, expenses: 9800 },
  { revenue: 9350, expenses: 9900 },
  { revenue: 9100, expenses: 10020 },
  { revenue: 9480, expenses: 9950 },
  { revenue: 9260, expenses: 10080 },
  { revenue: 9520, expenses: 10120 },
  { revenue: 9380, expenses: 9960 },
  { revenue: 9610, expenses: 10240 },
  { revenue: 9440, expenses: 10060 },
  { revenue: 9566, expenses: 10144 },
  { revenue: 9640, expenses: 10320 },
  { revenue: 9720, expenses: 10410 },
]

/** 逐月安全库存覆盖率：在安全库存之上的物料占全部参评物料的比例。
 *  ⛔ 与两列柱**无算术关系**（覆盖率来自物料明细，柱是吨位合计），
 *  所以它必须独立成数组，不能由 revenue/expenses 推。 */
// prettier-ignore
export const COVERAGE: number[] = [
  0.68, 0.70, 0.66, 0.71, 0.73, 0.75,
  0.72, 0.77, 0.74, 0.78, 0.81, 0.83,
]

/** What November had collected when the feed opened, on `AS_OF`. */
export const OPENING_POSTED: Figures = { revenue: 8763.0, expenses: 9380.0 }

/** January to October 2025, then November to December 2025. */
export const PRIOR_YTD: Figures = { revenue: 9180, expenses: 9760 }
// prettier-ignore
export const PRIOR_LATE: Figures[] = [
  { revenue: 9480, expenses: 10050 },
  { revenue: 9600, expenses: 10240 },
]

export type Granularity = "month" | "quarter"
/** 真库存快照按窗口看，与 demo 的月度/季度口径分开。 */
export type RealGranularity = "7d" | "30d"
export type AnyGranularity = Granularity | RealGranularity
export type GranularityOption = { value: AnyGranularity; label: string }

export const GRANULARITIES = [
  { value: "month", label: "按月" },
  { value: "quarter", label: "按季" },
] as const satisfies readonly GranularityOption[]

export const REAL_GRANULARITIES = [
  { value: "30d", label: "30天" },
  { value: "7d", label: "7天" },
] as const satisfies readonly GranularityOption[]

export type ViewState = {
  granularity: AnyGranularity
  forecast: boolean
  target: boolean
  /** 工具栏的可选项；demo 不设，仍读 GRANULARITIES。 */
  granularities?: readonly GranularityOption[]
}

export const DEFAULT_VIEW: ViewState = {
  granularity: "month",
  forecast: true,
  target: true,
}

/** 真数据首帧落在 30 天窗口；demo 仍用 DEFAULT_VIEW。 */
export const DEFAULT_REAL_VIEW: ViewState = {
  ...DEFAULT_VIEW,
  granularity: "30d",
  granularities: REAL_GRANULARITIES,
}

export const CHART_CONFIG = {
  revenue: {
    label: "原材料库存",
    theme: {
      light: "var(--color-indigo-500)",
      dark: "var(--color-indigo-400)",
    },
  },
  expenses: {
    label: "产品库存",
    theme: {
      light: "var(--color-slate-300)",
      dark: "var(--color-slate-600)",
    },
  },
  margin: {
    label: "安全库存覆盖率",
    theme: {
      light: "var(--color-emerald-600)",
      dark: "var(--color-emerald-400)",
    },
  },
} satisfies ChartConfig

export type SeriesKey = keyof typeof CHART_CONFIG
export type BarKey = Exclude<SeriesKey, "margin">

/** Legend and tooltip dots, in the config's colours. */
export const SWATCHES = {
  revenue: "bg-indigo-500 dark:bg-indigo-400",
  expenses: "bg-slate-300 dark:bg-slate-600",
  margin: "bg-emerald-600 dark:bg-emerald-400",
} satisfies Record<SeriesKey, string>

/** A period's place in the close: books shut, posting now, or projected. */
export type Status = "closed" | "open" | "forecast"

/** The books as entries stand: the open month's postings, share gone and run
 *  rate, months closed since the feed opened, and each reforecast factor. */
export type Ledger = {
  open: number
  posted: Figures
  share: number
  pace: Figures
  closed: Figures[]
  bias: Figures[]
}

/** One plotted column: a month or a quarter. */
export type Period = Figures & {
  key: string
  /** 真快照柱的完整日期标题；demo 不传，仍按月份推标题。 */
  title?: string
  /** First month of the period, 0 to 11. */
  start: number
  months: number
  status: Status
  /** Actuals inside the column: all of a closed one, none of a forecast. */
  posted: Figures
  net: number
  /** Actual margin to date, or the projected one for a forecast column. */
  margin: number
  projectedMargin: number
}

const MONTH = new Intl.DateTimeFormat("zh-CN", {
  month: "short",
  timeZone: "UTC",
})
export const monthName = (index: number) =>
  MONTH.format(Date.UTC(FISCAL_YEAR, index, 1))
export const monthStart = (index: number) => Date.UTC(FISCAL_YEAR, index, 1)

const sum = (items: Figures[], key: keyof Figures) =>
  items.reduce((total, item) => total + item[key], 0)

/** 一段月份（索引 start 起、count 个月）的加权安全库存覆盖率。 */
export function coverageOf(start: number, count: number) {
  const slice = COVERAGE.slice(start, start + count)
  return slice.length
    ? slice.reduce((total, value) => total + value, 0) / slice.length
    : 0
}

/** Totals for a run of months, plus that span's coverage.
 *  ⛔ 覆盖率由调用方传入（它有月份坐标），不在这里由吨位推。 */
export function totalsOf(items: Figures[], coverage = 0) {
  const revenue = sum(items, "revenue")
  const expenses = sum(items, "expenses")
  const net = revenue - expenses
  return { revenue, expenses, net, margin: coverage }
}

export const figuresOf = (value: (key: BarKey) => number): Figures => ({
  revenue: value("revenue"),
  expenses: value("expenses"),
})

/** The share of a month's plan due by `share` of the month: the accruals on
 *  the 1st, then an even spread. */
export const dueBy = (share: number) => ACCRUED + (1 - ACCRUED) * share

/** A run rate past 10% either side of plan is held at 10%. */
const PACE_LIMIT = 0.1
/** Half the open month's run-rate gap carries into the rest of the year. */
const CARRY = 0.5
const NONE: Figures = { revenue: 0, expenses: 0 }

export function ledgerOf(
  open: number,
  posted: Figures,
  share: number,
  closed: Figures[],
  bias: Figures[]
): Ledger {
  const pace = figuresOf((key) => {
    const rate = posted[key] / (MONTHS[open][key] * dueBy(share))
    return Math.min(1 + PACE_LIMIT, Math.max(1 - PACE_LIMIT, rate))
  })
  return { open, posted, share, pace, closed, bias }
}

/** One month as the ledger stands: its projected total, its actuals and
 *  where it sits in the close. */
function monthOf(month: number, ledger: Ledger) {
  const plan = MONTHS[month]
  const carry = (key: BarKey) => 1 + CARRY * (ledger.pace[key] - 1)
  if (month < ledger.open) {
    const actual = month < OPEN_MONTH ? plan : ledger.closed[month - OPEN_MONTH]
    return { total: actual, posted: actual, status: "closed" as Status }
  }
  if (month === ledger.open) {
    // Posted so far, plus the rest of the plan moved by half the run rate.
    const total = figuresOf(
      (key) =>
        ledger.posted[key] + plan[key] * (1 - dueBy(ledger.share)) * carry(key)
    )
    return { total, posted: ledger.posted, status: "open" as Status }
  }
  const bias = ledger.bias[month]
  const total = figuresOf((key) => plan[key] * bias[key] * carry(key))
  return { total, posted: NONE, status: "forecast" as Status }
}

/** Every month of the year as the ledger stands. */
export const yearOf = (ledger: Ledger) =>
  MONTHS.map((_, month) => monthOf(month, ledger))

/** Last year over the same span, for every vs last year.
 *  去年没有逐月覆盖率底稿，沿用今年同期的覆盖率作对照（近似，注释在此声明）。 */
export function priorOf(ledger: Ledger) {
  // 同样只比**去年同一个月的时点值**，不累加。
  const index = Math.min(ledger.open - OPEN_MONTH, PRIOR_LATE.length - 1)
  const open = PRIOR_LATE[Math.max(0, index)]
  const due = figuresOf((key) => open[key] * dueBy(ledger.share))
  return totalsOf([due], coverageOf(ledger.open, 1))
}

/** The columns a view plots: months or quarters, forecast ones optional.
 *  Without the forecast, the open column shows its actuals alone. */
export function periodsOf(
  granularity: Granularity,
  withForecast: boolean,
  ledger: Ledger
): Period[] {
  const size = granularity === "month" ? 1 : 3
  const year = yearOf(ledger)
  const periods: Period[] = []
  for (let start = 0; start < year.length; start += size) {
    const months = year.slice(start, start + size)
    const status: Status = months.some((month) => month.status === "open")
      ? "open"
      : months.every((month) => month.status === "closed")
        ? "closed"
        : "forecast"
    if (status === "forecast" && !withForecast) break
    const coverage = coverageOf(start, size)
    const actual = totalsOf(
      months.map((month) => month.posted),
      coverage
    )
    const total = withForecast
      ? totalsOf(
          months.map((month) => month.total),
          coverage
        )
      : actual
    periods.push({
      key: size === 1 ? monthName(start) : `Q${start / 3 + 1}`,
      start,
      months: size,
      status,
      revenue: total.revenue,
      expenses: total.expenses,
      posted: { revenue: actual.revenue, expenses: actual.expenses },
      net: status === "forecast" ? total.net : actual.net,
      margin: status === "forecast" ? total.margin : actual.margin,
      projectedMargin: total.margin,
    })
  }
  return periods
}
