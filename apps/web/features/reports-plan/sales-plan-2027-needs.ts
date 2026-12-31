/**
 * 2027 年度采购计划 · 按「内销销售计划销量 × 消耗量」自动计算需要数量。
 *
 * 口径（用户 2026-12-18 拍板）：
 * - 先按成品销量 × 消耗量算出该组成品的原料总需要量（组目标）；
 * - 单牌号组直接取组目标；
 * - 多牌号组按组内每行 2024+2025+2026 三年出库量占比分摊（权重取 row.years 三年之和，缺失年按 0），
 *   分摊保留 2 位小数，四舍五入尾差补到该组权重最大的行，保证组内合计严格等于组目标；
 * - 组内某行权重为 0 时该行分摊 0；
 * - 未纳入本映射的分类/行保持原有三年中位数自动值；H08GX 两行与水玻璃三行仍由
 *   need-overrides.ts 人工固定，不由本模块接管。
 *
 * 组目标来源：优先使用用户上传并保存的销售计划（SQLite sales_plan_snapshots 解析结果，
 * 由调用方 loadSavedSalesPlan 后传入）；没有上传或数据损坏时回退到内置默认 2027 数值。
 *
 * 只改 need，并用现有 purchaseOf / amountOf 重算 total/qty/amount；
 * stock/reserve/price/years/source 等保持系统当前口径不动。
 */
import { amountOf, purchaseOf, type YearValues } from "./rebuild-plan"
import {
  SALES_PLAN_GROUPS,
  salesPlanTargets,
  type SalesPlanData,
} from "./sales-plan-2027"

const r2 = (n: number) => Math.round(n * 100) / 100

export type SalesPlanAllocationRow = {
  name: string
  category: string
  need: number
  reserve: number
  stock: number
  total: number
  qty: number
  amount: number
  price: number
  years: YearValues
}

export type SalesPlanGroup = {
  key: string
  /** 成品 → 材料 的说明，便于测试与排查 */
  product: string
  /** 2027 内销销售计划销量（吨） */
  sales: number
  /** 发货区域消耗量（吨原料/吨成品） */
  consumption: number
  /** 组目标 = 销量 × 消耗量（保留 2 位小数） */
  target: number
  match: (row: Pick<SalesPlanAllocationRow, "name" | "category">) => boolean
}

const ROW_MATCHERS: Record<
  string,
  (row: Pick<SalesPlanAllocationRow, "name" | "category">) => boolean
> = {
  盘条H08A: (row) => row.name === "盘条H08A",
  "盘条H08A(Y)": (row) => row.name === "盘条H08A(Y)",
  不锈钢丝: (row) => row.category === "不锈钢丝",
  碳钢钢带: (row) => row.category === "钢带" && row.name.startsWith("碳钢"),
  不锈钢钢带: (row) => row.category === "钢带" && row.name.startsWith("不锈钢"),
  有色金属: (row) => row.category === "有色金属",
  焊带: (row) => row.category === "加工原材料" && row.name.includes("焊带"),
}

function groupsFor(plan?: SalesPlanData | null): SalesPlanGroup[] {
  return salesPlanTargets(plan).map((g) => ({
    key: g.key,
    product: g.product,
    sales: g.volume,
    consumption: g.consumption,
    target: g.target,
    match: ROW_MATCHERS[g.key],
  }))
}

/** 内置默认 2027 数值（未上传销售计划 / 文件损坏时使用，也供测试核对）。 */
export const SALES_PLAN_2027: readonly SalesPlanGroup[] = SALES_PLAN_GROUPS.map((spec) => ({
  key: spec.key,
  product: spec.product,
  sales: spec.defaultSales,
  consumption: spec.defaultConsumption,
  target: r2(spec.defaultSales * spec.defaultConsumption),
  match: ROW_MATCHERS[spec.key],
}))

/** 三年出库权重：row.years 的 2024/2025/2026 之和，缺失年按 0。 */
export function yearWeight(years: YearValues): number {
  return r2((years[2024] ?? 0) + (years[2025] ?? 0) + (years[2026] ?? 0))
}

function setNeed<T extends SalesPlanAllocationRow>(row: T, need: number) {
  const n = r2(need)
  row.need = n
  row.total = r2(n + row.reserve)
  row.qty = purchaseOf(n, row.reserve, row.stock)
  row.amount = amountOf(row.qty, row.price)
}

/**
 * 把销售计划映射/分摊应用到组装好的 rows（排序/重新编号后、算分类汇总前调用）。
 * plan 缺省时使用内置默认 2027 销量/消耗量；上传后传入保存的销售计划即可按新销量重算。
 * 返回每组命中行数与分摊后的组内合计，便于核对组目标是否精确守恒。
 */
export function applySalesPlanNeeds<T extends SalesPlanAllocationRow>(
  rows: T[],
  plan?: SalesPlanData | null
) {
  const applied: { key: string; rows: number; need: number; target: number }[] = []

  for (const group of groupsFor(plan)) {
    const members = rows.filter((row) => group.match(row))
    if (!members.length) continue

    if (members.length === 1) {
      // 单牌号组：直接取组目标，不受历史出库权重影响。
      setNeed(members[0], group.target)
    } else {
      const weights = members.map((row) => yearWeight(row.years))
      const totalWeight = weights.reduce((sum, w) => sum + w, 0)
      if (totalWeight > 0) {
        const allocated = weights.map((w) => r2((group.target * w) / totalWeight))
        // 尾差补到权重最大的行（并列最大取第一行），保证组内合计严格等于组目标。
        let maxIndex = 0
        weights.forEach((w, i) => {
          if (w > weights[maxIndex]) maxIndex = i
        })
        const diff = r2(
          group.target - allocated.reduce((sum, value) => sum + value, 0)
        )
        allocated[maxIndex] = r2(allocated[maxIndex] + diff)
        members.forEach((row, i) => setNeed(row, allocated[i]))
      } else {
        // 组内完全没有出库记录：全部按 0 分摊。
        members.forEach((row) => setNeed(row, 0))
      }
    }

    applied.push({
      key: group.key,
      rows: members.length,
      need: r2(members.reduce((sum, row) => sum + row.need, 0)),
      target: group.target,
    })
  }

  return { applied }
}
