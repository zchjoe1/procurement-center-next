import { addMonths, format, startOfMonth } from "date-fns"

export type FinanceView = "actuals" | "plan" | "variance"
export type FinanceSection =
  | "all"
  | "liquidity"
  | "operating"
  | "revenue"
  | "funding"

export interface IFinancePoint {
  actual: number
  plan: number
}

export type FinanceSeries = Record<string, IFinancePoint>

export interface IFinanceMonth {
  key: string
  label: string
  shortLabel: string
}

/** 全期汇总模式：values 只有一个这个键，实际=本期全年、计划=上年全年。 */
export const SUMMARY_KEY = "__summary__"

/** 年度计划明细的字段（来自 Excel），父行是类别合计，子行是单条物料。 */
export interface PlanFields {
  unit: string
  price: number | null
  need: number
  reserve: number
  total: number
  stock: number
  qty: number
  amount: number
  q1: number
  q2: number
  q3: number
  q4: number
  q1Amount: number
  q2Amount: number
  q3Amount: number
  q4Amount: number
  /** 数据来源标注（桥匹配 / 草案保留 / 价沿用草案 / 季度草案），纯文本 */
  source: string
}

export interface IFinanceLine {
  id: string
  label: string
  section: Exclude<FinanceSection, "all">
  searchTerms?: string[]
  values: FinanceSeries
  /** 构成占比（0-100），仅汇总模式使用；不传则不显示占比列。 */
  share?: number
  children?: IFinanceLine[]
  /** 计划表字段；不传时组件保持财务口径的原样。 */
  planFields?: PlanFields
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
      parent: IFinanceLine
    }

export const FINANCE_VIEW_TABS: { value: FinanceView; label: string }[] = [
  { value: "actuals", label: "本期" },
  { value: "plan", label: "上期" },
  { value: "variance", label: "差异" },
]

export const SECTION_OPTIONS: {
  value: FinanceSection
  label: string
}[] = [
  { value: "all", label: "全部" },
  { value: "liquidity", label: "流动" },
  { value: "operating", label: "经营" },
  { value: "revenue", label: "收入" },
  { value: "funding", label: "筹资" },
]

// Deterministic anchor, like every other block in the registry: a live
// `new Date()` would differ between prerender and hydration and make the
// demo non-reproducible. It does mean the window has to be moved forward
// when it falls behind, which is what stranded the calendar here before:
// the five-month window ended in June while the disabled range is derived
// from it, so every date in the actual current month was unselectable.
const NOW = new Date("2026-08-15T12:00:00")
const previewStartMonth = addMonths(startOfMonth(NOW), -4)

export const FINANCE_MONTHS: IFinanceMonth[] = Array.from(
  { length: 5 },
  (_, index) => {
    const month = addMonths(previewStartMonth, index)

    return {
      key: format(month, "yyyy-MM"),
      label: format(month, "yyyy年M月"),
      shortLabel: format(month, "M月"),
    }
  }
)

export const DEFAULT_RANGE_START = 0

/**
 * 从真实 lines 的 values key 生成月份轴（接真数据时用；不传 lines 的 demo
 * 仍走上面的 FINANCE_MONTHS）。key 形如 2026-01，去掉模块写死的 2026-08 锚点，
 * 真库有 12 个月就落 12 列，一分数据不漏。
 */
export function monthsFromLines(lines: IFinanceLine[]): IFinanceMonth[] {
  const keys = new Set<string>()
  const collect = (line: IFinanceLine) => {
    Object.keys(line.values ?? {}).forEach((key) => keys.add(key))
    line.children?.forEach(collect)
  }
  lines.forEach(collect)
  return [...keys]
    .filter((key) => /^\d{4}-\d{2}$/.test(key))
    .sort()
    .map((key) => ({
      key,
      label: `${key.slice(0, 4)}年${Number(key.slice(5))}月`,
      shortLabel: `${Number(key.slice(5))}月`,
    }))
}

function buildSeries(actuals: number[], plans: number[]): FinanceSeries {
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

/** 金额单位是「万元」：采购分析的金额口径。负数用括号表示，沿用原写法。 */
export function formatFinanceCurrency(value: number) {
  const formatter = new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 0,
  })

  if (value < 0) {
    return `(${formatter.format(Math.abs(value))})`
  }

  return formatter.format(value)
}

const incomeChildren: IFinanceLine[] = [
  {
    id: "subscriptions",
    label: "Recurring Subscription Revenue Base",
    section: "revenue",
    searchTerms: ["arr", "mrr", "collections"],
    values: buildSeries(
      [48000, 46000, 54000, 58000, 79000, 69000],
      [50000, 49000, 52000, 58000, 72000, 73000]
    ),
  },
  {
    id: "implementation-services",
    label: "Implementation Services Revenue Stream",
    section: "revenue",
    searchTerms: ["services", "enablement"],
    values: buildSeries(
      [14000, 10000, 12000, 16000, 21000, 18000],
      [15000, 13000, 14000, 16000, 19000, 20000]
    ),
  },
  {
    id: "expansion-bookings",
    label: "Expansion Deal Collections Timing",
    section: "revenue",
    searchTerms: ["upsell", "expansion"],
    values: buildSeries(
      [10000, 8000, 16000, 17000, 18000, 17000],
      [10000, 16000, 19000, 22000, 19000, 19000]
    ),
  },
]

const expenseChildren: IFinanceLine[] = [
  {
    id: "payroll",
    label: "Core Team Payroll Load",
    section: "operating",
    searchTerms: ["salary", "headcount"],
    values: buildSeries(
      [-68000, -72000, -79000, -84000, -86000, -89000],
      [-69000, -71000, -76000, -80000, -82000, -85000]
    ),
  },
  {
    id: "cloud-infra",
    label: "Cloud Infrastructure Spend Load",
    section: "operating",
    searchTerms: ["hosting", "aws", "infra"],
    values: buildSeries(
      [-18000, -19000, -23000, -34000, -19000, -21000],
      [-19000, -20000, -22000, -30000, -21000, -21000]
    ),
  },
  {
    id: "sales-programs",
    label: "Sales Program Spend Mix",
    section: "operating",
    searchTerms: ["demand gen", "events", "programs"],
    values: buildSeries(
      [-21000, -24000, -28000, -42000, -18000, -24000],
      [-23000, -26000, -28000, -36000, -29000, -30000]
    ),
  },
  {
    id: "g-and-a",
    label: "G&A Compliance Spend Load",
    section: "operating",
    searchTerms: ["legal", "finance", "compliance"],
    values: buildSeries(
      [-12000, -11000, -12000, -24000, -10000, -13000],
      [-11000, -13000, -12000, -20000, -12000, -13000]
    ),
  },
]

const fundingChildren: IFinanceLine[] = [
  {
    id: "venture-debt",
    label: "Venture Debt Drawdown Timing",
    section: "funding",
    searchTerms: ["debt"],
    values: buildSeries([0, 0, 0, 0, 160000, 0], [0, 0, 0, 0, 120000, 0]),
  },
  {
    id: "partner-prepay",
    label: "Partner Channel Prepayment Timing",
    section: "funding",
    searchTerms: ["channel", "prepay"],
    values: buildSeries([0, 0, 0, 22000, 24000, 0], [0, 0, 0, 18000, 18000, 0]),
  },
  {
    id: "rd-credit",
    label: "R&D Tax Credit Timing",
    section: "funding",
    searchTerms: ["tax credit"],
    values: buildSeries([0, 0, 0, 12000, 14000, 0], [0, 0, 0, 0, 12000, 0]),
  },
]

const incomeLine: IFinanceLine = {
  id: "income",
  label: "Income",
  section: "revenue",
  searchTerms: ["revenue", "collections"],
  values: sumSeries(incomeChildren),
  children: incomeChildren,
}

const expensesLine: IFinanceLine = {
  id: "expenses",
  label: "Expenses",
  section: "operating",
  searchTerms: ["opex", "spend"],
  values: sumSeries(expenseChildren),
  children: expenseChildren,
}

const fundingLine: IFinanceLine = {
  id: "funding",
  label: "Funding",
  section: "funding",
  searchTerms: ["capital", "debt", "credit"],
  values: sumSeries(fundingChildren),
  children: fundingChildren,
}

const burnChildren: IFinanceLine[] = [
  {
    id: "collections",
    label: "Customer Cash Collection Pace",
    section: "operating",
    searchTerms: ["income", "receipts"],
    values: cloneSeries(incomeLine.values),
  },
  {
    id: "operating-outflows",
    label: "Operating Cash Outflow Load",
    section: "operating",
    searchTerms: ["expenses", "outflows"],
    values: cloneSeries(expensesLine.values),
  },
]

const burnLine: IFinanceLine = {
  id: "burn",
  label: "Burn",
  section: "operating",
  searchTerms: ["net burn", "cash burn", "operating movement"],
  values: sumSeries(burnChildren),
  children: burnChildren,
}

const cashBaseValues = buildSeries(
  [243000, 181000, 121000, 62000, 245000, 202000],
  [248000, 196000, 144000, 92000, 188000, 151000]
)

const cashChildren: IFinanceLine[] = [
  {
    id: "opening-cash-balance",
    label: "Opening Cash Balance Carryover",
    section: "liquidity",
    searchTerms: ["starting cash", "opening balance"],
    values: subtractSeries(cashBaseValues, [
      burnLine.values,
      fundingLine.values,
    ]),
  },
  {
    id: "operating-cash-movement",
    label: "Operating Cash Movement Impact",
    section: "liquidity",
    searchTerms: ["burn", "operating movement"],
    values: cloneSeries(burnLine.values),
  },
  {
    id: "capital-inflow-events",
    label: "Capital Inflow Event Timing",
    section: "liquidity",
    searchTerms: ["funding", "capital inflows"],
    values: cloneSeries(fundingLine.values),
  },
]

const cashLine: IFinanceLine = {
  id: "cash",
  label: "Cash",
  section: "liquidity",
  searchTerms: ["closing cash", "cash balance", "treasury"],
  values: sumSeries(cashChildren),
  children: cashChildren,
}

export const TREASURY_LINES: IFinanceLine[] = [
  cashLine,
  burnLine,
  incomeLine,
  expensesLine,
  fundingLine,
]