/**
 * 2027 年度采购计划 · 保留的人工固定需要数量（2026-12-18 用户调整）。
 *
 * 来源：年度采购计划-2027(3).xlsx 里用户手调的行。2026-12-18 起其余 19 行已改由
 * sales-plan-2027-needs.ts 按「内销销售计划销量 × 消耗量」+ 三年出库结构自动分摊，
 * 这里只保留不由公式接管的 5 行：H08GX 两行 + 水玻璃三行。
 *
 * 按重建计划行的 name 精确匹配（含全角/半角括号）。只覆盖这 5 行的 need，并重算
 * total/qty/amount；库存、储备、价格、年份与来源仍走系统当前口径。
 */
import { amountOf, purchaseOf } from "./rebuild-plan"

export const NEED_OVERRIDES: Record<string, number> = {
  "盘条H08GX（宝钢）": 1432,
  "盘条H08GX（武钢）": 2576,
  "钾钠水玻璃(2.6M)": 3000,
  "钾钠水玻璃(3.1M)": 5000,
  "钠水玻璃(2.8M)": 120,
}

const r2 = (n: number) => Math.round(n * 100) / 100

export type NeedOverrideRow = {
  name: string
  need: number
  reserve: number
  stock: number
  total: number
  qty: number
  amount: number
  price: number
}

/**
 * 把人工覆盖应用到组装好的 rows（调用方在排序/重新编号之后、算分类汇总之前调用）。
 * 只动命中的行：need/total/qty/amount；stock/reserve/price 等保持不变。
 */
export function applyNeedOverrides<T extends NeedOverrideRow>(rows: T[]) {
  const hits = new Map<string, number>()
  for (const row of rows) {
    if (!Object.prototype.hasOwnProperty.call(NEED_OVERRIDES, row.name)) continue
    hits.set(row.name, (hits.get(row.name) ?? 0) + 1)
    const need = NEED_OVERRIDES[row.name]
    row.need = need
    row.total = r2(need + row.reserve)
    row.qty = purchaseOf(need, row.reserve, row.stock)
    row.amount = amountOf(row.qty, row.price)
  }
  const names = Object.keys(NEED_OVERRIDES)
  return {
    applied: names.filter((name) => hits.has(name)),
    missing: names.filter((name) => !hits.has(name)),
    duplicated: [...hits.entries()]
      .filter(([, count]) => count > 1)
      .map(([name]) => name),
  }
}
