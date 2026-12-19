/**
 * 官方 chart-54 的数据层：只把云成本演示数据换成年度计划真实数据。
 * 组件结构、配色、动效、交互逻辑全部保持官方原样。
 * 预算=计划金额、已花=实际金额、上一期=上年同期实际，单位统一为万元。
 */
import { ANNUAL_PLANS, type AnnualPlan } from "../../../../features/reports-plan/data/annual-plans"
import { ACTUAL_BY_CATEGORY_YUAN } from "../../../../features/reports-plan/data/plan-actuals"
import { actualAmountOf } from "../../../../features/reports-plan/plan-data"

/** 最后一个有实际开票的日期。 */
export const AS_OF = Date.UTC(2026, 11, 2)

// Types

export type RangeKey = "y2026"
export type CategoryKey = string
export type SortKey = "budget" | "headroom" | "cost"

export interface Option<T extends string> {
  value: T
  label: string
}

export interface ViewState {
  range: RangeKey
  focus: CategoryKey | null
  sort: SortKey
}

export interface Service {
  key: string
  label: string
  category: CategoryKey
  monthly: number
  growth: number
}

const monthlyWan = (yuan: number) => Math.round((yuan / 12 / 1e4) * 100) / 100

/** 按年份构造官方块的数据层：计划金额=预算、实际金额=花费，单位万元。 */
export function planDataOf(year: number, override?: AnnualPlan | null) {
  const plan = override ?? ANNUAL_PLANS[year]
  if (!plan) return null
  const thisYear = ACTUAL_BY_CATEGORY_YUAN[year] ?? {}
  const lastYear = ACTUAL_BY_CATEGORY_YUAN[year - 1] ?? {}
  // 草案年（如 2027）没有当年实际：用上一年实际作参照，让玫瑰图有长度、
  // 中心比值表达「上年实际 ÷ 本年计划」。已有实际的年份不受影响。
  const actualForDisplay = plan.draft ? lastYear : thisYear
  // 显示名可能已换成库存口径（碳钢盘条/钢带），取实际值时映射回 plan-actuals 的旧 key
  const actualOf = (source: Record<string, number>, name: string) =>
    actualAmountOf(name, source)
  const categories = Object.fromEntries(plan.categories.map((c) => [c.name, { label: c.name }]))
  const keys = plan.categories.map((c) => c.name)
  const budgets = Object.fromEntries(plan.categories.map((c) => [c.name, monthlyWan(c.amount)]))
  const services = plan.categories.map((c, index) => ({
    key: `cat-${index}-${c.name}`, label: c.name, category: c.name,
    monthly: monthlyWan(actualOf(actualForDisplay, c.name)), growth: 0,
  }))
  const colors = Object.fromEntries(plan.categories.map((c) => [c.name, `var(--color-${c.color}-500)`]))
  const history = Object.fromEntries(services.map((svc) => [
    svc.key,
    [
      ...Array.from({ length: 12 }, () => monthlyWan(actualOf(lastYear, svc.category))),
      ...Array.from({ length: 12 }, () => svc.monthly),
    ],
  ]))
  return { categories, keys, budgets, services, colors, history, label: `${year} 年计划` }
}

const base = planDataOf(2026)!

export const CATEGORIES: Record<CategoryKey, { label: string }> = base.categories
export const CATEGORY_KEYS: CategoryKey[] = base.keys
export const BUDGETS: Record<CategoryKey, number> = base.budgets
export const SERVICES: Service[] = base.services
export const CATEGORY_COLORS: Record<CategoryKey, string> = base.colors

export const SERVICE_TONES = [86, 70, 56, 44, 34]

export const MONTHS = 24
/** 前 12 月是上年同期实际，后 12 月是本年实际的月均值，均来自真数据。 */
export const HISTORY: Record<string, number[]> = base.history

// Options

export const RANGES = [
  { value: "y2026", label: "全年计划", name: "全年计划", months: 12, days: 365 },
] as const satisfies readonly (Option<RangeKey> & {
  name: string
  months: number
  days: number
})[]

export const SORTS: Option<SortKey>[] = [
  { value: "budget", label: "完成率" },
  { value: "headroom", label: "尚差金额" },
  { value: "cost", label: "实际金额" },
]

export const DEFAULT_VIEW: ViewState = {
  range: "y2026",
  focus: null,
  sort: "budget",
}

export const CONNECT_COMMAND = ""
