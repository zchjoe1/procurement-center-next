import { prisma } from "@/lib/db"
import { getRecentInvoiceSuppliers } from "@/lib/supplier-alias"

/**
 * 近三年有采购发票、但供应商档案里没有的开票抬头，自动补进 supplier 目录。
 *
 * 只补基础行：名称原样、供货物资取近三年发票材料（顿号连接）、其他字段留空，
 * 不编造分级/定点/联系方式。补进来的条目可以在档案里编辑、关联别名或被删除。
 * 幂等：按名称唯一索引 INSERT OR IGNORE；短时间内重复读取不重复扫表。
 */

const THROTTLE_MS = 60_000
let lastRun = 0
let inflight: Promise<number> | null = null

export async function ensureRecentInvoiceSuppliers(): Promise<number> {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) return 0
  if (inflight) return inflight
  if (Date.now() - lastRun < THROTTLE_MS) return 0
  inflight = run()
    .catch(() => 0)
    .finally(() => {
      inflight = null
      lastRun = Date.now()
    })
  return inflight
}

async function run(): Promise<number> {
  const invoices = await getRecentInvoiceSuppliers()
  if (invoices.length === 0) return 0
  let existing: { name: string }[]
  try {
    existing = await prisma.supplier.findMany({ select: { name: true } })
  } catch {
    return 0
  }
  const have = new Set(existing.map((row) => row.name))
  const missing = invoices.filter((row) => !have.has(row.name))
  if (missing.length === 0) return 0

  let inserted = 0
  for (const row of missing) {
    try {
      inserted += await prisma.$executeRawUnsafe(
        `INSERT OR IGNORE INTO supplier
           (name, contact, category, rating, lead_time, status, designated, materials, address, phone)
         VALUES (?, '', '', 0, '', '', '', ?, '', '')`,
        row.name,
        row.materials.join("、")
      )
    } catch {
      // 个别行失败不影响其它行；下次读取会再次尝试。
    }
  }
  return inserted
}
