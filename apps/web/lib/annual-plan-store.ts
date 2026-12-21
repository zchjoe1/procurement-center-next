import { ensureAnnualPlanTables } from "@/lib/annual-plan-tables"
import { prisma } from "@/lib/db"

import type {
  AnnualPlan,
  PlanCategory,
  PlanDetail,
} from "@/features/reports-plan/plan-types"

/**
 * 年度采购计划读层（server-only）：DB → 领域对象。
 * 原先是 features/reports-plan/data/annual-plans.ts 静态生成物（306KB 进了客户端包），
 * 现在存 annual_plans / annual_plan_details，由这里读出（首次访问幂等建表+播种）。
 */
export async function getAnnualPlan(year: number): Promise<AnnualPlan | null> {
  await ensureAnnualPlanTables()
  const [row, details] = await Promise.all([
    prisma.annualPlan.findUnique({ where: { year } }),
    prisma.annualPlanDetail.findMany({ where: { year }, orderBy: { seq: "asc" } }),
  ])
  if (!row) return null
  return {
    year: row.year,
    draft: row.draft,
    total: row.total,
    monthly: row.monthly,
    cash: row.cash,
    acceptance: row.acceptance,
    coverage: row.coverage,
    categories: parseCategories(row.categories),
    details: details.map(
      (d): PlanDetail => ({
        no: d.no,
        category: d.category,
        name: d.name,
        spec: d.spec,
        unit: d.unit,
        price: d.price,
        need: d.need,
        reserve: d.reserve,
        total: d.total,
        stock: d.stock,
        qty: d.qty,
        amount: d.amount,
        q1: d.q1,
        q2: d.q2,
        q3: d.q3,
        q4: d.q4,
        q1Amount: d.q1Amount,
        q2Amount: d.q2Amount,
        q3Amount: d.q3Amount,
        q4Amount: d.q4Amount,
        source: d.source,
      })
    ),
  }
}

function parseCategories(raw: string): PlanCategory[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PlanCategory[]) : []
  } catch {
    return []
  }
}
