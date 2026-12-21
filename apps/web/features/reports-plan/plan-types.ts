/**
 * 年度采购计划的共用类型与年度常量（纯类型、无数据）。
 *
 * 数据已入库（annual_plans / annual_plan_details，读走 lib/annual-plan-store.ts）；
 * 原 data/annual-plans.ts 生成物改为 lib/annual-plans-seed.json 种子，不再进客户端包。
 *
 * 口径：封面「计划封面」→ KPI 与 11 类汇总；「明细」→ 明细表。
 * 2027 是草案：分类来自「分类汇总」，计划价格取 2026 一年实际采购的加权均价（金额÷数量），
 * 不用 2026 计划价、也不按三年发票算均价；现款/承兑两列源表没有，留 null 显示「—」。
 * 2024 无计划文件，年度切换显示空态，不编造数据。
 * 金额单位：元；数量单位：吨（个别物料单位见明细行）。
 */
export type PlanDetail = {
  no: number
  category: string
  name: string
  spec: string
  unit: string
  price: number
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
  source: string
}

export type PlanCategory = {
  name: string
  qty: number
  amount: number
  monthlyQty: number
  monthlyAmount: number
  quarterlyQty: number
  quarterlyAmount: number
  rows: number
  color: string
}

export type AnnualPlan = {
  year: number
  draft: boolean
  total: number
  monthly: number
  cash: number | null
  acceptance: number | null
  coverage: string
  categories: PlanCategory[]
  details: PlanDetail[]
}

export const PLAN_YEARS = [2024, 2025, 2026, 2027] as const

export type PlanYear = (typeof PLAN_YEARS)[number]
