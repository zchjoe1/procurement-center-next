/** 把重建计划数据转成年度计划页共用的 AnnualPlan，让四卡/玫瑰图/明细表同源。 */
import type { AnnualPlan, PlanCategory, PlanDetail } from "./data/annual-plans"
import type { RebuildPlanData } from "./rebuild-plan-data"

/** 把采购数量均分到四季。
 *  先把取整后的采购数量按整数均分（余数 0–3 依次放入前几季），再把原始小数尾差均摊回四季：
 *  - 四份内部之和精确等于原采购数量；
 *  - 页面/导出按整数取整后，四季相加也等于取整后的采购数量（不再出现 39×4=156 vs 157 的尾差）。
 *  负尾差只摊到非零季度，避免小数量出现负数。 */
export function splitQuarters(qty: number): [number, number, number, number] {
  const rounded = Math.round(qty)
  const base = Math.floor(rounded / 4)
  const out: number[] = [base, base, base, base]
  for (let i = 0; i < rounded - base * 4; i++) out[i] += 1
  const diff = qty - rounded
  if (diff !== 0) {
    const idx =
      diff < 0
        ? out.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0)
        : [0, 1, 2, 3]
    if (idx.length) for (const i of idx) out[i] += diff / idx.length
  }
  return out as [number, number, number, number]
}

export function annualPlanFromRebuild(data: RebuildPlanData): AnnualPlan {
  const details: PlanDetail[] = data.rows.map((r) => {
    // 老计划表口径：全年平均分摊到四季（每季数量 = 采购数量 ÷ 4，季度金额 = 季度数量 × 计划价格）。
    // 均分后按整数尾差分配（见 splitQuarters）：内部四份之和 = 采购数量，取整显示/导出四季之和
    // 也等于取整后的采购数量；季度金额 = 季度数量 × 计划价格。
    // 无计划价格的整笔金额汇总行采购数量为 0，四季数量/金额自然为 0（不拆整笔金额）。
    const [q1, q2, q3, q4] = splitQuarters(r.qty)
    return {
      no: r.no, category: r.category, name: r.name, spec: r.spec, unit: r.unit,
      price: r.price, need: r.need, reserve: r.reserve,
      total: r.total, stock: r.stock, qty: r.qty, amount: r.amount,
      q1, q2, q3, q4,
      q1Amount: q1 * r.price, q2Amount: q2 * r.price,
      q3Amount: q3 * r.price, q4Amount: q4 * r.price,
      source: r.source,
    }
  })

  const categories: PlanCategory[] = data.categories.map((c) => ({
    name: c.name, qty: c.qty, amount: c.amount, rows: c.rows, color: c.color,
    monthlyQty: c.monthlyQty, monthlyAmount: c.monthlyAmount,
    quarterlyQty: c.quarterlyQty, quarterlyAmount: c.quarterlyAmount,
  }))

  return {
    year: 2027,
    draft: true,
    total: data.total,
    monthly: Math.round((data.total / 12) * 100) / 100,
    cash: null,
    acceptance: null,
    coverage: "自动生成 · 发票+桥出库重建",
    categories,
    details,
  }
}
