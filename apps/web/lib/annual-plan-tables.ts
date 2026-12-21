import seed from "@/lib/annual-plans-seed.json"
import { prisma } from "@/lib/db"

import type { AnnualPlan } from "@/features/reports-plan/plan-types"

/**
 * 年度采购计划两张表的幂等建表 + 空库种子导入（照 mail-tables 先例）。
 *
 * ⛔ 生产镜像无 prisma CLI，部署不能依赖手工建表/迁移；所有读入口先 await ensureAnnualPlanTables()。
 *    种子 lib/annual-plans-seed.json = 原 features/reports-plan/data/annual-plans.ts（三份 Excel 解析结果）。
 *    本机 db push 过也不冲突（IF NOT EXISTS）；SQL 列名/默认值与 prisma/schema.prisma 对齐。
 */

let ensurePromise: Promise<void> | null = null

export function ensureAnnualPlanTables(): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      await prisma.$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS annual_plans (
          year INTEGER PRIMARY KEY,
          draft INTEGER NOT NULL DEFAULT 0,
          total REAL NOT NULL DEFAULT 0,
          monthly REAL NOT NULL DEFAULT 0,
          cash REAL,
          acceptance REAL,
          coverage TEXT NOT NULL DEFAULT '',
          categories TEXT NOT NULL DEFAULT '[]'
        )`
      )
      await prisma.$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS annual_plan_details (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          year INTEGER NOT NULL DEFAULT 0,
          seq INTEGER NOT NULL DEFAULT 0,
          no INTEGER NOT NULL DEFAULT 0,
          category TEXT NOT NULL DEFAULT '',
          name TEXT NOT NULL DEFAULT '',
          spec TEXT NOT NULL DEFAULT '',
          unit TEXT NOT NULL DEFAULT '',
          price REAL NOT NULL DEFAULT 0,
          need REAL NOT NULL DEFAULT 0,
          reserve REAL NOT NULL DEFAULT 0,
          total REAL NOT NULL DEFAULT 0,
          stock REAL NOT NULL DEFAULT 0,
          qty REAL NOT NULL DEFAULT 0,
          amount REAL NOT NULL DEFAULT 0,
          q1 REAL NOT NULL DEFAULT 0,
          q2 REAL NOT NULL DEFAULT 0,
          q3 REAL NOT NULL DEFAULT 0,
          q4 REAL NOT NULL DEFAULT 0,
          q1_amount REAL NOT NULL DEFAULT 0,
          q2_amount REAL NOT NULL DEFAULT 0,
          q3_amount REAL NOT NULL DEFAULT 0,
          q4_amount REAL NOT NULL DEFAULT 0,
          source TEXT NOT NULL DEFAULT ''
        )`
      )
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS annual_plan_details_year_seq_idx
           ON annual_plan_details(year, seq)`
      )
      if ((await prisma.annualPlan.count()) === 0) await seedAnnualPlans()
    })().catch((error) => {
      ensurePromise = null
      throw error
    })
  }
  return ensurePromise
}

async function seedAnnualPlans(): Promise<void> {
  const plans: Record<string, AnnualPlan> = seed
  await prisma.$transaction(
    async (tx) => {
      for (const [yearKey, plan] of Object.entries(plans)) {
        const year = Number(yearKey)
        await tx.annualPlan.create({
          data: {
            year,
            draft: plan.draft,
            total: plan.total,
            monthly: plan.monthly,
            cash: plan.cash,
            acceptance: plan.acceptance,
            coverage: plan.coverage,
            categories: JSON.stringify(plan.categories),
          },
        })
        await tx.annualPlanDetail.createMany({
          data: plan.details.map((d, seq) => ({
            year,
            seq,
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
          })),
        })
      }
    },
    { timeout: 60_000 }
  )
}
