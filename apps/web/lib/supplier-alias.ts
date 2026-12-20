import { prisma } from "@/lib/db"

/**
 * 供应商开票抬头别名：母公司与代理/销售公司的发票抬头归并到同一档案供应商。
 *
 * - supplier_alias.alias 全局唯一，alias → supplier_id；
 * - 匹配优先级：别名优先，未命中再按 supplier.name 精确匹配；
 * - 生产库若尚未 db push 出 supplier_alias，所有读法降级为空 Map，不拖垮供应商页。
 */

const INVOICE_BASE_FILTER = "(COALESCE(src,'') != 'nc' OR COALESCE(nc_status,'') IN ('2','3'))"

/** 近三年（含今年）的日本年。 */
export function recentInvoiceYears(now = new Date()): number[] {
  const year = now.getFullYear()
  return [year, year - 1, year - 2]
}

export interface RecentInvoiceSupplier {
  name: string
  /** 近三年价税合计（分） */
  cents: number
  docs: number
  /** 近三年出现过的材料名，按金额倒序 */
  materials: string[]
}

/** 近三年发票里出现过的全部开票抬头（未做任何档案匹配）。 */
export async function getRecentInvoiceSuppliers(): Promise<RecentInvoiceSupplier[]> {
  const years = recentInvoiceYears().map(String)
  const placeholders = years.map(() => "?").join(",")
  try {
    const [sums, materialRows] = await Promise.all([
      prisma.$queryRawUnsafe<
        { name: string; cents: bigint | number; docs: bigint | number }[]
      >(
        `SELECT supplier AS name, SUM(total_amount_cents) AS cents,
                COUNT(DISTINCT invoice_no) AS docs
           FROM purchase_invoice
          WHERE ${INVOICE_BASE_FILTER} AND supplier <> ''
            AND substr(ym, 1, 4) IN (${placeholders})
          GROUP BY supplier
          ORDER BY cents DESC`,
        ...years
      ),
      prisma.$queryRawUnsafe<
        { name: string; material: string; cents: bigint | number }[]
      >(
        `SELECT supplier AS name, material_name AS material,
                SUM(total_amount_cents) AS cents
           FROM purchase_invoice
          WHERE ${INVOICE_BASE_FILTER} AND supplier <> ''
            AND material_name <> ''
            AND substr(ym, 1, 4) IN (${placeholders})
          GROUP BY supplier, material_name
          ORDER BY cents DESC`,
        ...years
      ),
    ])
    const byName = new Map<string, RecentInvoiceSupplier>()
    for (const row of sums) {
      if (!row.name) continue
      byName.set(row.name, {
        name: row.name,
        cents: Number(row.cents ?? 0),
        docs: Number(row.docs ?? 0),
        materials: [],
      })
    }
    for (const row of materialRows) {
      const entry = byName.get(row.name)
      if (entry && row.material && !entry.materials.includes(row.material)) {
        entry.materials.push(row.material)
      }
    }
    return [...byName.values()]
  } catch {
    return []
  }
}

/** alias → 档案供应商名。表缺失或读失败时返回空 Map。 */
export async function getSupplierAliasMap(): Promise<Map<string, string>> {
  try {
    const [aliases, suppliers] = await Promise.all([
      prisma.supplierAlias.findMany({
        select: { alias: true, supplierId: true },
      }),
      prisma.supplier.findMany({ select: { id: true, name: true } }),
    ])
    const nameById = new Map(suppliers.map((row) => [row.id, row.name]))
    const map = new Map<string, string>()
    for (const row of aliases) {
      const name = nameById.get(row.supplierId)
      if (name) map.set(row.alias, name)
    }
    return map
  } catch {
    return new Map()
  }
}
