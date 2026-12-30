import { addMonths, format, startOfMonth } from "date-fns"

import type { QualityBatchRow } from "@/lib/quality-contract"

import {
  MONTHS as CASH_MONTHS,
  OPENING_BALANCE,
  type InflowKey,
  type MonthRow,
  type OutflowKey,
} from "../data"

/**
 * The Cash Flow page's line grid, ReUI data-grid-expansion-2 (Cash Flow
 * Waterfall), with Margin's lines: the chart's twelve closed months, Nov 2025
 * to Oct 2026, opening on the last five. Customize: PLAN below; the actuals
 * come from the chart's MONTHS.
 */

export type FinanceView = "actuals" | "plan" | "variance"
export type FinanceSection =
  "all" | "liquidity" | "operating" | "revenue" | "funding"

interface IFinancePoint {
  actual: number
  plan: number
}

export type FinanceSeries = Record<string, IFinancePoint>

interface IFinanceMonth {
  key: string
  label: string
}

/** 真实检测行才有的五个字段；演示行没有，仍走 columns.tsx 的旧映射。 */
export interface BatchDetail {
  entrust: string
  origin: string
  spec: string
  date: string
  status: string
  verdict: string
}

export interface IFinanceLine {
  id: string
  label: string
  section: Exclude<FinanceSection, "all">
  searchTerms?: string[]
  values: FinanceSeries
  children?: IFinanceLine[]
  detail?: BatchDetail
}

export type FinanceTableRow =
  | {
      kind: "line"
      id: string
      line: IFinanceLine
    }
  | {
      kind: "detail"
      id: string
      line: IFinanceLine
    }

export const FINANCE_VIEW_TABS: { value: FinanceView; label: string }[] = [
  { value: "actuals", label: "正在检测" },
  { value: "plan", label: "已判定" },
  { value: "variance", label: "不合格" },
]

export const SECTION_OPTIONS: {
  value: FinanceSection
  label: string
}[] = [
  { value: "all", label: "全部批次" },
  { value: "liquidity", label: "来料待检" },
  { value: "operating", label: "检测中" },
  { value: "revenue", label: "已判定" },
  { value: "funding", label: "复检" },
]

// Deterministic anchor, like every other block in the registry: a live
// `new Date()` would differ between prerender and hydration and make the
// demo non-reproducible. It does mean the window has to be moved forward
// when it falls behind, which is what stranded the calendar here before:
// the five-month window ended in June while the disabled range is derived
// from it, so every date in the actual current month was unselectable.
// Margin's anchor is October 2026, the last month closed on the demo's
// Nov 04; the twelve months are the chart's.
const NOW = new Date("2026-10-15T12:00:00")
const previewStartMonth = addMonths(startOfMonth(NOW), -11)

export const FINANCE_MONTHS: IFinanceMonth[] = Array.from(
  { length: 12 },
  (_, index) => {
    const month = addMonths(previewStartMonth, index)

    return {
      key: format(month, "yyyy-MM"),
      label: format(month, "yyyy年M月"),
    }
  }
)

/** The grid opens on the last five months, Jun to Oct 2026, the block's span. */
export const DEFAULT_RANGE_START = 7

export function buildSeries(actuals: number[], plans: number[]): FinanceSeries {
  return Object.fromEntries(
    FINANCE_MONTHS.map((month, index) => [
      month.key,
      {
        actual: actuals[index] ?? 0,
        plan: plans[index] ?? 0,
      },
    ])
  )
}

function sumSeries(lines: IFinanceLine[]): FinanceSeries {
  return Object.fromEntries(
    FINANCE_MONTHS.map((month) => [
      month.key,
      lines.reduce<IFinancePoint>(
        (sum, line) => ({
          actual: sum.actual + line.values[month.key].actual,
          plan: sum.plan + line.values[month.key].plan,
        }),
        { actual: 0, plan: 0 }
      ),
    ])
  )
}

function cloneSeries(values: FinanceSeries): FinanceSeries {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, { ...value }])
  )
}

function subtractSeries(base: FinanceSeries, subtractors: FinanceSeries[]) {
  return Object.fromEntries(
    FINANCE_MONTHS.map((month) => [
      month.key,
      subtractors.reduce<IFinancePoint>(
        (sum, values) => ({
          actual: sum.actual - values[month.key].actual,
          plan: sum.plan - values[month.key].plan,
        }),
        { ...base[month.key] }
      ),
    ])
  )
}

export function getFinanceDisplayValue(
  line: IFinanceLine,
  monthKey: string,
  view: FinanceView
) {
  const point = line.values[monthKey]

  if (!point) return 0
  if (view === "actuals") return point.actual
  if (view === "plan") return point.plan
  return point.actual - point.plan
}

export function getFinanceVariancePercent(
  line: IFinanceLine,
  monthKey: string
) {
  const point = line.values[monthKey]

  if (!point || point.plan === 0) return null
  return ((point.actual - point.plan) / Math.abs(point.plan)) * 100
}

/** 检测数据口径：批次为整数，沿用括号表示负数（不合格差额）。 */
export function formatFinanceCurrency(value: number) {
  const formatter = new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 0,
  })

  if (value < 0) {
    return `(${formatter.format(Math.abs(value))} 批)`
  }

  return `${formatter.format(value)} 批`
}

// ── Margin's lines ──
// Actuals are the Cash Flow chart's own months (../data.ts): income is the
// Dashboard's net revenue, spend its burn, each closing balance the one the
// chart plots and the Cash Runway tile reads. Interest sits in Treasury, not
// Income, so the operating line is revenue less spend. Plans below.

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0)

/** Spend reads negative, as the block's expense lines do; zero stays 0. */
const spend = (value: number) => (value === 0 ? 0 : -value)

/** A month's figure off the chart's ledger, in FINANCE_MONTHS order. */
function actualsOf(read: (month: MonthRow) => number) {
  return FINANCE_MONTHS.map((month) => {
    const row = CASH_MONTHS.find((item) => item.key === month.key)
    return row ? read(row) : 0
  })
}

/** $ thousands to whole dollars, so 67.58 is 67,580 and never 67,579.99. */
const thousands = (values: number[]) =>
  values.map((value) => Math.round(value * 1000))

// $ thousands a month, Nov 2025 to Oct 2026.
// - Income: the KPI row's revenue plan (../../dashboard/components/kpi/
//   data.ts), split at the revenue chart's 29.6% services share. July's
//   services were planned at $44.8K and came in at $39.2K.
// - Interest: as earned.
// - Spend: set so the operating plan nets where the month did, to the $1K
//   (June $8K against $10.8K). Revenue runs close to burn, so that line nets
//   to a few thousand either way, and the block reads a miss on it as a
//   percentage of plan. Hosting and vendors were held to $21K from June and
//   ran at $23K; payroll and marketing fill the rest in their actual mix.
// prettier-ignore
const PLAN = {
  subscriptions: [67.58, 68.99, 70.40, 73.22, 77.44, 83.07, 87.30, 88.70, 83.20, 90.82, 89.41, 85.18],
  services:      [28.42, 29.01, 29.60, 30.78, 32.56, 34.93, 36.70, 37.30, 44.80, 38.18, 37.59, 35.82],
  interest:      [10,    10,    10,    10,    10,    10,    10,    10,    10,    10,    10,    10   ],
  payroll:       [69.8,  68.2,  76.6,  76.4,  75.8,  77.7,  71.2,  70.0,  75.4,  76.2,  81.4,  85.2 ],
  vendors:       [22,    22,    22,    22,    22,    22,    22,    21,    21,    21,    21,    21   ],
  office:        [ 9,     9,     9,     9,     9,     9,     9,     9,     9,     9,     9,     9   ],
  marketing:     [17.2,  16.8,  12.4,  19.6,  19.2,  11.3,  17.8,  11.0,  19.6,  19.8,  13.6,  21.8 ],
  taxes:         [ 0,     0,     7,     0,     0,     7,     0,     7,     0,     0,     7,     0   ],
} satisfies Record<InflowKey | OutflowKey, number[]>

const inflowSeries = (key: InflowKey) =>
  buildSeries(
    actualsOf((month) => month.inflows[key]),
    thousands(PLAN[key])
  )

const outflowSeries = (key: OutflowKey) =>
  buildSeries(
    actualsOf((month) => spend(month.outflows[key])),
    thousands(PLAN[key]).map(spend)
  )

const incomeChildren: IFinanceLine[] = [
  {
    id: "subscriptions",
    label: "铝矾土",
    section: "revenue",
    searchTerms: ["arr", "mrr", "growth", "starter", "scale"],
    values: inflowSeries("subscriptions"),
  },
  {
    id: "services",
    label: "金属铬",
    section: "revenue",
    searchTerms: ["services", "onboarding", "advisory"],
    values: inflowSeries("services"),
  },
]

const expenseChildren: IFinanceLine[] = [
  {
    id: "payroll",
    label: "中碳锰铁",
    section: "operating",
    searchTerms: ["salary", "headcount"],
    values: outflowSeries("payroll"),
  },
  {
    id: "vendors",
    label: "萤石",
    section: "operating",
    searchTerms: ["hosting", "aws", "infra", "tools"],
    values: outflowSeries("vendors"),
  },
  {
    id: "office",
    label: "盘条 H08A",
    section: "operating",
    searchTerms: ["rent", "office"],
    values: outflowSeries("office"),
  },
  {
    id: "marketing",
    label: "硅铁",
    section: "operating",
    searchTerms: ["demand gen", "ads", "events"],
    values: outflowSeries("marketing"),
  },
  {
    id: "taxes",
    label: "低合金锰铁",
    section: "operating",
    searchTerms: ["tax"],
    values: outflowSeries("taxes"),
  },
]

const fundingChildren: IFinanceLine[] = [
  {
    id: "interest",
    label: "焊材辅料",
    section: "funding",
    searchTerms: ["interest", "deposits", "yield"],
    values: inflowSeries("interest"),
  },
]

/** Each month's closing balance off the chart's ledger, in FINANCE_MONTHS
 *  order: the balance the Cash Flow chart plots for that month. */
const CLOSING = (() => {
  let balance = OPENING_BALANCE
  const byMonth = new Map<string, number>()
  for (const row of CASH_MONTHS) {
    balance +=
      sum(Object.values(row.inflows)) - sum(Object.values(row.outflows))
    byMonth.set(row.key, balance)
  }
  return FINANCE_MONTHS.map((month) => byMonth.get(month.key) ?? 0)
})()

/**
 * The lines a person adds and edits, under the three parents that sum them.
 * Cash and Operating Flow are worked out from these, so a change to one plan
 * reaches every line it rolls into. Actuals are booked: a line's months come
 * from the ledger, and only its name and plan change (./book.ts).
 */
export interface LineBook {
  income: IFinanceLine[]
  expenses: IFinanceLine[]
  funding: IFinanceLine[]
  /** Names given to the worked-out lines, by id; the rest keep their own. */
  labels: Readonly<Partial<Record<DerivedId, string>>>
}

/** The lines under Cash and Operating Flow, by id, with their own names. */
export const DERIVED_LABELS = {
  collections: "合格批次回补",
  "operating-outflows": "不合格来源",
  "opening-cash-balance": "期初合格批次",
  "operating-cash-movement": "本期检测变动",
  "treasury-income": "复检合格",
} as const

export type DerivedId = keyof typeof DERIVED_LABELS

export const derivedLabel = (book: LineBook, id: DerivedId) =>
  book.labels[id] ?? DERIVED_LABELS[id]

export const SEED_BOOK: LineBook = {
  income: incomeChildren,
  expenses: expenseChildren,
  funding: fundingChildren,
  labels: {},
}

/** The grid's five lines from a book, in the block's order. */
export function buildTreasuryLines(book: LineBook): IFinanceLine[] {
  const incomeLine: IFinanceLine = {
    id: "income",
    label: "合格批次",
    section: "revenue",
    searchTerms: ["revenue", "collections"],
    values: sumSeries(book.income),
    children: book.income,
  }

  const expensesLine: IFinanceLine = {
    id: "expenses",
    label: "不合格批次",
    section: "operating",
    searchTerms: ["opex", "spend", "burn"],
    values: sumSeries(book.expenses),
    children: book.expenses,
  }

  const fundingLine: IFinanceLine = {
    id: "funding",
    label: "复检批次",
    section: "funding",
    searchTerms: ["interest", "treasury", "deposits"],
    values: sumSeries(book.funding),
    children: book.funding,
  }

  const burnChildren: IFinanceLine[] = [
    {
      id: "collections",
      label: derivedLabel(book, "collections"),
      section: "operating",
      searchTerms: ["income", "receipts"],
      values: cloneSeries(incomeLine.values),
    },
    {
      id: "operating-outflows",
      label: derivedLabel(book, "operating-outflows"),
      section: "operating",
      searchTerms: ["expenses", "outflows"],
      values: cloneSeries(expensesLine.values),
    },
  ]

  const burnLine: IFinanceLine = {
    id: "burn",
    label: "检测净批次",
    section: "operating",
    searchTerms: ["net burn", "cash burn", "operating movement"],
    values: sumSeries(burnChildren),
    children: burnChildren,
  }

  // The plan closes each month from where it actually opened, so the opening
  // line reads the same in Actuals and Plan.
  const cashBaseValues = buildSeries(
    CLOSING,
    FINANCE_MONTHS.map((month, index) => {
      const opening =
        CLOSING[index] -
        burnLine.values[month.key].actual -
        fundingLine.values[month.key].actual
      return (
        opening +
        burnLine.values[month.key].plan +
        fundingLine.values[month.key].plan
      )
    })
  )

  const cashChildren: IFinanceLine[] = [
    {
      id: "opening-cash-balance",
      label: derivedLabel(book, "opening-cash-balance"),
      section: "liquidity",
      searchTerms: ["starting cash", "opening balance"],
      values: subtractSeries(cashBaseValues, [
        burnLine.values,
        fundingLine.values,
      ]),
    },
    {
      id: "operating-cash-movement",
      label: derivedLabel(book, "operating-cash-movement"),
      section: "liquidity",
      searchTerms: ["burn", "operating movement"],
      values: cloneSeries(burnLine.values),
    },
    {
      id: "treasury-income",
      label: derivedLabel(book, "treasury-income"),
      section: "liquidity",
      searchTerms: ["interest", "treasury"],
      values: cloneSeries(fundingLine.values),
    },
  ]

  const cashLine: IFinanceLine = {
    id: "cash",
    label: "检测合计",
    section: "liquidity",
    searchTerms: ["closing cash", "cash balance", "treasury"],
    values: sumSeries(cashChildren),
    children: cashChildren,
  }

  return [cashLine, burnLine, incomeLine, expensesLine, fundingLine]
}

/** The lines as seeded, before any edit. */
export const TREASURY_LINES: IFinanceLine[] = buildTreasuryLines(SEED_BOOK)

/** 状态列的真实文案：老接口 state=judged/testing + verdict。 */
export function statusOfBatch(row: QualityBatchRow) {
  // LIMS 已批准批常缺 pddate/presult，留在在检快照里按原始状态显示「已批准」，
  // 不写已判定表、不进合格率分母。
  if (row.limsStatus === "已批准") return "已批准"
  return row.state === "testing" ? "检测中" : row.verdict
}

/**
 * 真实批次行 → 表格的 book。月份系列留 0：老接口只给批次级检验日期，
 * 没有「批次 × 月份」的目标/实际两列，不能猜；可见的五个字段全是真值。
 */
export function buildQualityBook(rows: QualityBatchRow[]): LineBook {
  const book: LineBook = { income: [], expenses: [], funding: [], labels: {} }
  rows.forEach((row, index) => {
    const line: IFinanceLine = {
      id: `batch:${row.entrust_no}:${index}`,
      label: row.material || "—",
      section: "revenue",
      searchTerms: [row.entrust_no, row.origin, row.verdict, row.limsStatus].filter(
        (term): term is string => Boolean(term)
      ),
      values: buildSeries(
        FINANCE_MONTHS.map(() => 0),
        FINANCE_MONTHS.map(() => 0)
      ),
      detail: {
        entrust: row.entrust_no || "—",
        origin: row.origin || "—",
        spec: row.spec || "",
        date: row.test_date || "—",
        status: statusOfBatch(row),
        verdict: row.verdict,
      },
    }
    if (row.state === "testing") {
      line.section = "funding"
      book.funding.push(line)
    } else if (row.verdict === "不合格") {
      line.section = "operating"
      book.expenses.push(line)
    } else {
      book.income.push(line)
    }
  })
  return book
}
