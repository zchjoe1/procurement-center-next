/**
 * 年度计划的展示派生：KPI、分类占比、明细合计、完成率。
 * 只做纯计算，不取数、不碰 Prisma —— 数据来自 data/*.ts 静态文件。
 */
import type {
  AnnualPlan,
  PlanCategory,
  PlanDetail,
} from "./plan-types"
import {
  ACTUAL_BY_CATEGORY_YUAN,
  ACTUAL_THROUGH,
  ACTUAL_TOTAL_YUAN,
} from "./data/plan-actuals"

export type RangeMode = "year" | "month" | "quarter"

export const RANGE_MODES: { value: RangeMode; label: string }[] = [
  { value: "year", label: "全年" },
  { value: "month", label: "月均" },
  { value: "quarter", label: "季均" },
]

/** Tailwind 静态类名：色值只用于品类身份（不是状态），且都带 dark 对。 */
export const SWATCH: Record<string, string> = {
  sky: "bg-sky-500 dark:bg-sky-400",
  violet: "bg-violet-500 dark:bg-violet-400",
  teal: "bg-teal-500 dark:bg-teal-400",
  emerald: "bg-emerald-500 dark:bg-emerald-400",
  amber: "bg-amber-500 dark:bg-amber-400",
  rose: "bg-rose-500 dark:bg-rose-400",
  fuchsia: "bg-fuchsia-500 dark:bg-fuchsia-400",
  orange: "bg-orange-500 dark:bg-orange-400",
  indigo: "bg-indigo-500 dark:bg-indigo-400",
  green: "bg-green-500 dark:bg-green-400",
  slate: "bg-slate-500 dark:bg-slate-400",
  zinc: "bg-zinc-500 dark:bg-zinc-400",
}

export const swatchOf = (color: string) => SWATCH[color] ?? SWATCH.zinc

/** Excel 明细与封面汇总的两处简称差异，色源与取数都走这里，避免漂移。 */
const CATEGORY_ALIAS: Record<string, string> = {
  药芯焊丝: "药芯焊丝钢带",
  有色焊丝: "有色",
}
export const normalizeCategoryName = (name: string) => CATEGORY_ALIAS[name] ?? name

/** 新方案的分类名 → plan-actuals.ts 里的旧 key（可多对一，如化工原料=化工+水玻璃）。
 *  混合粉没有历史分类（老表 431细粉归化工），映射为空数组 → 去年实际为 0（不编造）。 */
const ACTUAL_KEYS: Readonly<Record<string, readonly string[]>> = {
  碳钢盘条: ["盘元"],
  钢带: ["药芯焊丝钢带"],
  有色金属: ["有色"],
  化工原料: ["化工", "水玻璃"],
  加工原材料: ["焊带"],
  包装材料: ["包装"],
  其他: ["维修保障"],
  混合粉: [],
}
export const actualKeysOf = (name: string): readonly string[] =>
  ACTUAL_KEYS[name] ?? [name]

/** 单 key 旧调用兼容：多 key（化工原料）请用 actualAmountOf 求和。 */
export const actualKeyOf = (name: string) => actualKeysOf(name)[0] ?? name

/** 分类去年实际（元）：按 actualKeysOf 全部旧 key 求和；无映射/无数据为 0。 */
export function actualAmountOf(
  name: string,
  byCategory: Readonly<Record<string, number>>
): number {
  return actualKeysOf(name).reduce((sum, key) => sum + (byCategory[key] ?? 0), 0)
}

export const num = (value: number, digits = 0) =>
  value.toLocaleString("zh-CN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })

/** 元 → 亿元，保留两位；计划表的钱都是这个量级。 */
export const yi = (yuan: number) => num(yuan / 1e8, 2)

export function kpiOf(plan: AnnualPlan) {
  const actual = ACTUAL_TOTAL_YUAN[plan.year] ?? 0
  const pct = plan.total > 0 ? (actual / plan.total) * 100 : null
  const splitTotal = (plan.cash ?? 0) + (plan.acceptance ?? 0)
  return {
    actual,
    pct,
    qty: plan.categories.reduce((sum, c) => sum + c.qty, 0),
    cashShare: splitTotal > 0 ? ((plan.cash ?? 0) / splitTotal) * 100 : null,
    cash: plan.cash,
    acceptance: plan.acceptance,
    through: ACTUAL_THROUGH[plan.year] ?? "",
  }
}

/**
 * 现款 / 承兑：源表有值（2025/2026）直接用；2027 草案源表没有这两列，
 * 按导出封面同一口径推导：承兑 = 月平均 × 60%，现款 = 月平均 × 40%。
 * derived=true 表示是推导值，UI 必须标出口径，不能当成源数据。
 */
export function paymentSplitOf(
  plan: AnnualPlan,
  kpi: ReturnType<typeof kpiOf> = kpiOf(plan)
) {
  const derived = kpi.cash == null || kpi.acceptance == null
  const month = plan.total / 12
  const cash = derived ? month * 0.4 : (kpi.cash as number)
  const acceptance = derived ? month * 0.6 : (kpi.acceptance as number)
  return {
    cash,
    acceptance,
    derived,
    cashShare:
      cash + acceptance > 0 ? (cash / (cash + acceptance)) * 100 : null,
  }
}

export type CategoryRow = {
  name: string
  qty: number
  amount: number
  /** 占全年计划金额的百分比 */
  share: number
  /** 条形长度：相对本视图最大品类，便于短列表里比高低 */
  bar: number
  rows: number
  color: string
}

export function categoryRows(plan: AnnualPlan, mode: RangeMode): CategoryRow[] {
  const pick = (c: PlanCategory) =>
    mode === "month"
      ? { qty: c.monthlyQty, amount: c.monthlyAmount }
      : mode === "quarter"
        ? { qty: c.quarterlyQty, amount: c.quarterlyAmount }
        : { qty: c.qty, amount: c.amount }
  const max = plan.categories.reduce(
    (peak, c) => Math.max(peak, pick(c).amount),
    0
  )
  return plan.categories.map((c) => {
    const { qty, amount } = pick(c)
    return {
      name: c.name,
      qty,
      amount,
      share: plan.total > 0 ? (c.amount / plan.total) * 100 : 0,
      bar: max > 0 ? (amount / max) * 100 : 0,
      rows: c.rows,
      color: c.color,
    }
  })
}

export type CompareRow = {
  name: string
  planAmount: number
  actual: number
  pct: number | null
  /** 偏差金额：实际 − 计划（元） */
  delta: number
}

/** 只比金额：数量混用吨/公斤/张/只/个，不能加总。 */
export function compareRows(plan: AnnualPlan): CompareRow[] {
  const byCategory = ACTUAL_BY_CATEGORY_YUAN[plan.year] ?? {}
  return plan.categories.map((c) => {
    const actual = actualAmountOf(c.name, byCategory)
    return {
      name: c.name,
      planAmount: c.amount,
      actual,
      pct: c.amount > 0 ? (actual / c.amount) * 100 : null,
      delta: actual - c.amount,
    }
  })
}

/** 偏差最大的类别：按金额绝对值，不按百分比（小类别的 0% 会霸榜）。 */
export function biggestGap(rows: CompareRow[]): CompareRow | null {
  return rows.reduce<CompareRow | null>(
    (best, row) => (!best || Math.abs(row.delta) > Math.abs(best.delta) ? row : best),
    null
  )
}

export function detailTotals(rows: PlanDetail[]) {
  return rows.reduce(
    (sum, d) => ({
      need: sum.need + d.need,
      reserve: sum.reserve + d.reserve,
      total: sum.total + d.total,
      qty: sum.qty + d.qty,
      amount: sum.amount + d.amount,
      q1: sum.q1 + d.q1,
      q2: sum.q2 + d.q2,
      q3: sum.q3 + d.q3,
      q4: sum.q4 + d.q4,
    }),
    { need: 0, reserve: 0, total: 0, qty: 0, amount: 0, q1: 0, q2: 0, q3: 0, q4: 0 }
  )
}
