/**
 * 把新方案数据（桥+库）转成年度计划页共用的 AnnualPlan，供四卡、玫瑰图、明细表同源使用。
 * 纯前端派生，不引入 Prisma；季度拆分新方案没有，保留草案值并在来源列标注。
 */
import type {
  AnnualPlan,
  PlanCategory,
  PlanDetail,
} from "./data/annual-plans"
import { normalizeCategoryName } from "./plan-data"
import type { NewPlan, NewPlanRow } from "./new-plan"

const round2 = (v: number) => Math.round(v * 100) / 100

/** 只在 2027 新方案转换层改显示名；老方案数据文件不动。 */
const DISPLAY_NAME: Record<string, string> = {
  盘元: "碳钢盘条",
  药芯焊丝: "钢带",
  药芯焊丝钢带: "钢带",
}

export function annualPlanFromNew(newPlan: NewPlan, draft: AnnualPlan): AnnualPlan {
  const draftByNo = new Map(draft.details.map((d) => [d.no, d]))

  const details: PlanDetail[] = newPlan.rows.map((r: NewPlanRow) => {
    const old = draftByNo.get(r.no)
    const status = r.status === "桥匹配" ? "桥匹配" : r.status === "同码去重" ? "同码去重" : "草案保留"
    return {
      no: r.no, category: DISPLAY_NAME[r.category] ?? r.category,
      name: r.name, spec: r.spec, unit: r.unit,
      price: r.price, need: r.demand, reserve: r.reserve,
      total: round2(r.demand + r.reserve),
      stock: r.stock, qty: r.purchase, amount: r.amount,
      // 新方案没有季度拆分：保留草案原值，不按新需求编造
      q1: old?.q1 ?? 0, q2: old?.q2 ?? 0, q3: old?.q3 ?? 0, q4: old?.q4 ?? 0,
      q1Amount: old?.q1Amount ?? 0, q2Amount: old?.q2Amount ?? 0,
      q3Amount: old?.q3Amount ?? 0, q4Amount: old?.q4Amount ?? 0,
      source: `${status}${r.priceFromBridge ? "" : "·价沿用草案"}·季度草案${r.sourceNote ? "·" + r.sourceNote : ""}`,
    }
  })

  const byCat = new Map<string, PlanDetail[]>()
  for (const d of details) {
    const key = normalizeCategoryName(d.category)
    if (!byCat.has(key)) byCat.set(key, [])
    byCat.get(key)!.push(d)
  }
  const sum = (ds: PlanDetail[], read: (d: PlanDetail) => number) =>
    round2(ds.reduce((s, d) => s + read(d), 0))

  const categories: PlanCategory[] = draft.categories.map((c) => {
    const name = DISPLAY_NAME[c.name] ?? c.name
    const ds = byCat.get(name) ?? []
    const qty = sum(ds, (d) => d.qty)
    const amount = sum(ds, (d) => d.amount)
    return {
      ...c, name, qty, amount, rows: ds.length,
      monthlyQty: round2(qty / 12), monthlyAmount: round2(amount / 12),
      quarterlyQty: round2(qty / 4), quarterlyAmount: round2(amount / 4),
    }
  })
  for (const [name, ds] of byCat) {
    if (categories.some((c) => c.name === name)) continue
    const qty = sum(ds, (d) => d.qty)
    const amount = sum(ds, (d) => d.amount)
    categories.push({
      name, qty, amount, rows: ds.length,
      monthlyQty: round2(qty / 12), monthlyAmount: round2(amount / 12),
      quarterlyQty: round2(qty / 4), quarterlyAmount: round2(amount / 4),
      color: "zinc",
    })
  }

  const total = sum(details, (d) => d.amount)
  return {
    ...draft,
    total,
    monthly: round2(total / 12),
    categories,
    details,
  }
}
