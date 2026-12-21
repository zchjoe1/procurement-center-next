import { describe, expect, it } from "vitest"

import seed from "./annual-plans-seed.json"
import { getAnnualPlan } from "./annual-plan-store"
import { ensureAnnualPlanTables } from "./annual-plan-tables"
import { prisma } from "./db"

import type { AnnualPlan } from "@/features/reports-plan/plan-types"

const ANNUAL_PLANS = seed as unknown as Record<number, AnnualPlan>

describe("年度采购计划入库读取", () => {
  it("首次访问幂等建表并播种：三年计划与种子逐字段一致、行序不变", async () => {
    await ensureAnnualPlanTables()
    for (const year of [2025, 2026, 2027]) {
      const plan = await getAnnualPlan(year)
      expect(plan).toEqual(ANNUAL_PLANS[year])
    }
  })

  it("2024 无计划文件：返回 null，不编造数据", async () => {
    expect(await getAnnualPlan(2024)).toBeNull()
  })

  it("重复调用不会重复播种（表内仍为 3 年 / 562 行）", async () => {
    await ensureAnnualPlanTables()
    await getAnnualPlan(2027)
    expect(await prisma.annualPlan.count()).toBe(3)
    expect(await prisma.annualPlanDetail.count()).toBe(562)
  })
})
