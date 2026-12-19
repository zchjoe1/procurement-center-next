import { prisma } from "@/lib/db"

/**
 * 对账型用例守卫：断言「与库内真实业务数据一致」的用例只在有数据的库上跑。
 *
 * 背景：CI 环境（.github/workflows/ci.yml）用 prisma db push 生成空 schema 库——
 * 「库打不开」的连锁失败已由空库解决，但空库上对账无意义（如月采购额与
 * purchase_invoice 最新月对账，空表无行可对）。本地开发机真库全跑；
 * CI 空库自动 skip，门禁得以恢复阻塞（不再需要 continue-on-error）。
 */
export async function hasBusinessData(): Promise<boolean> {
  const rows = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT COUNT(*) AS n FROM purchase_invoice`
  )
  return Number(rows[0]?.n ?? 0) > 0
}
