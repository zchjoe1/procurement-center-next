import type { Prisma } from "@prisma/client"

import { prisma } from "@/lib/db"
import { getRecentInvoiceSuppliers } from "@/lib/supplier-alias"

/**
 * 近三年有采购发票、但供应商档案里没有的开票抬头，自动补进 supplier 目录。
 *
 * 只补基础行：名称原样、供货物资取近三年发票材料（顿号连接）、其他字段留空，
 * 不编造分级/定点/联系方式。补进来的条目可以在档案里编辑、关联别名或被删除。
 *
 * ⛔ 排除三类名称，杜绝删后复活 / 别名重壳：
 *   1. supplier 表已存在的 name；
 *   2. supplier_alias 已绑定到某档案供应商的 alias；
 *   3. 管理员主动删除并写入 app_setting（supplier.autoImport.ignored）的抬头名。
 */

export const AUTO_IMPORT_IGNORED_KEY = "supplier.autoImport.ignored"

const THROTTLE_MS = 60_000
let lastRun = 0
let inflight: Promise<number> | null = null

export function parseIgnoredNames(raw: string | null | undefined): Set<string> {
  if (!raw) return new Set()
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return new Set()
    return new Set(
      parsed.filter((item): item is string => typeof item === "string" && item.trim() !== "")
    )
  } catch {
    return new Set()
  }
}

/** 将被管理员删除的供应商名称加入自动补入忽略列表，防止 60s 后被静默复活。 */
export async function ignoreAutoImportSupplier(
  client: Prisma.TransactionClient | typeof prisma,
  name: string
): Promise<void> {
  const trimmed = name.trim()
  if (!trimmed) return
  const existing = await client.appSetting.findUnique({
    where: { key: AUTO_IMPORT_IGNORED_KEY },
    select: { value: true },
  })
  const names = parseIgnoredNames(existing?.value)
  if (names.has(trimmed)) return
  names.add(trimmed)
  const value = JSON.stringify([...names])
  await client.appSetting.upsert({
    where: { key: AUTO_IMPORT_IGNORED_KEY },
    create: { key: AUTO_IMPORT_IGNORED_KEY, value },
    update: { value },
  })
}

export async function ensureRecentInvoiceSuppliers(): Promise<number> {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) return 0
  if (inflight) return inflight
  if (Date.now() - lastRun < THROTTLE_MS) return 0
  inflight = syncRecentInvoiceSuppliers()
    .catch(() => 0)
    .finally(() => {
      inflight = null
      lastRun = Date.now()
    })
  return inflight
}

export async function syncRecentInvoiceSuppliers(): Promise<number> {
  const invoices = await getRecentInvoiceSuppliers()
  if (invoices.length === 0) return 0
  let existing: { name: string }[]
  try {
    existing = await prisma.supplier.findMany({ select: { name: true } })
  } catch {
    return 0
  }
  const [aliases, ignoredRow] = await Promise.all([
    prisma.supplierAlias
      .findMany({ select: { alias: true } })
      .catch(() => [] as { alias: string }[]),
    prisma.appSetting
      .findUnique({
        where: { key: AUTO_IMPORT_IGNORED_KEY },
        select: { value: true },
      })
      .catch(() => null),
  ])

  const excluded = new Set<string>(existing.map((row) => row.name))
  for (const row of aliases) excluded.add(row.alias)
  for (const name of parseIgnoredNames(ignoredRow?.value)) excluded.add(name)

  const missing = invoices.filter((row) => !excluded.has(row.name))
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
