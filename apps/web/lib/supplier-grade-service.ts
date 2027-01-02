/**
 * 年度合格定点供方评审表导入服务：解析 → 按发票抬头对齐供方 → 材料等级匹配 → 按年度入库。
 * 仅管理员可调用；供应商以发票抬头为锚点，等级按「供方 × 具体材料」唯一。
 */
import { prisma } from "@/lib/db"
import { getRecentInvoiceSuppliers, getSupplierAliasMap } from "@/lib/supplier-alias"

import {
  candidateMaterialKeys,
  normalizeInvoiceSupplier,
  normalizeMaterialKey,
  normalizeSupplierName,
  parseReviewSheet,
  type ReviewRow,
} from "./supplier-grade-match"

export type GradeBinding = {
  /** 评审表 F 列归一后的供方主体名 */
  supplierName: string
  /** 人工指定的发票抬头原文 */
  invoiceSupplier: string
}

export type GradeImportRow = ReviewRow & {
  invoiceSupplier: string
  supplierId: number | null
  materialMatched: boolean
}

export type GradeImportSummary = {
  year: number
  totalRows: number
  supplierCount: number
  matchedSupplierRows: number
  matchedMaterialRows: number
  unmatchedSuppliers: {
    name: string
    rows: number
    materials: string[]
  }[]
  invoiceSupplierOptions: string[]
  sampleRows: GradeImportRow[]
}

async function resolveContext() {
  const [invoices, aliasMap, suppliers] = await Promise.all([
    getRecentInvoiceSuppliers(),
    getSupplierAliasMap(),
    prisma.supplier.findMany({ select: { id: true, name: true } }),
  ])
  const supplierIdByName = new Map(suppliers.map((s) => [s.name, s.id]))
  const invoiceByNorm = new Map(
    invoices.map((inv) => [normalizeInvoiceSupplier(inv.name), inv])
  )
  // 评审表用供方主体名，发票可能开给已绑定的别名抬头（如宝山钢铁 ← 成都宝钢西部贸易）。
  // 仅补充未与抬头原名冲突的归一键，原名精确匹配仍优先。
  const invoiceByCanonicalNorm = new Map<string, (typeof invoices)[number]>()
  for (const inv of invoices) {
    const canonical = aliasMap.get(inv.name)
    if (!canonical || canonical === inv.name) continue
    const key = normalizeInvoiceSupplier(canonical)
    if (!invoiceByNorm.has(key) && !invoiceByCanonicalNorm.has(key)) {
      invoiceByCanonicalNorm.set(key, inv)
    }
  }
  // 每个发票抬头的材料候选键集合（用于预览材料等级能否命中发票材料名）。
  const materialKeysByInvoice = new Map(
    invoices.map((inv) => [
      inv.name,
      new Set(inv.materials.flatMap((m) => candidateMaterialKeys(m))),
    ])
  )
  const supplierIdOfInvoice = (invoiceName: string): number | null => {
    const mappedName = aliasMap.get(invoiceName) ?? invoiceName
    return supplierIdByName.get(mappedName) ?? null
  }
  return {
    invoiceByNorm,
    invoiceByCanonicalNorm,
    materialKeysByInvoice,
    supplierIdOfInvoice,
    invoiceSupplierOptions: invoices.map((i) => i.name).sort(),
  }
}

export async function buildGradeImport(
  buf: Buffer,
  bindings: GradeBinding[] = []
): Promise<{ year: number; rows: GradeImportRow[]; invoiceSupplierOptions: string[] }> {
  const parsed = parseReviewSheet(buf)
  const ctx = await resolveContext()
  const bindingByNorm = new Map(
    bindings
      .filter((b) => b.supplierName && b.invoiceSupplier)
      .map((b) => [normalizeSupplierName(b.supplierName), b.invoiceSupplier])
  )

  const rows: GradeImportRow[] = parsed.rows.map((row) => {
    const normSupplier = normalizeSupplierName(row.supplierName)
    const invoice =
      ctx.invoiceByNorm.get(normSupplier) ??
      (bindingByNorm.has(normSupplier)
        ? ctx.invoiceByNorm.get(normalizeInvoiceSupplier(bindingByNorm.get(normSupplier)!))
        : undefined) ??
      ctx.invoiceByCanonicalNorm.get(normSupplier)
    const invoiceSupplier = invoice?.name ?? ""
    const supplierId = invoiceSupplier
      ? ctx.supplierIdOfInvoice(invoiceSupplier)
      : null
    const invoiceKeys = invoiceSupplier
      ? ctx.materialKeysByInvoice.get(invoiceSupplier)
      : undefined
    const companyKey = normalizeMaterialKey(row.companyMaterial)
    const materialMatched = Boolean(
      invoiceKeys &&
        (invoiceKeys.has(row.materialKey) ||
          (companyKey && invoiceKeys.has(companyKey)))
    )
    return { ...row, invoiceSupplier, supplierId, materialMatched }
  })
  return {
    year: parsed.year,
    rows,
    invoiceSupplierOptions: ctx.invoiceSupplierOptions,
  }
}

function summarizeGradeRows(
  year: number,
  rows: GradeImportRow[],
  invoiceSupplierOptions: string[]
): GradeImportSummary {
  const unmatched = new Map<string, { rows: number; materials: Set<string> }>()
  for (const row of rows) {
    if (row.invoiceSupplier) continue
    const cur = unmatched.get(row.supplierName) ?? { rows: 0, materials: new Set<string>() }
    cur.rows += 1
    cur.materials.add(row.material)
    unmatched.set(row.supplierName, cur)
  }
  return {
    year,
    totalRows: rows.length,
    supplierCount: new Set(rows.map((r) => r.supplierName)).size,
    matchedSupplierRows: rows.filter((r) => r.invoiceSupplier).length,
    matchedMaterialRows: rows.filter((r) => r.materialMatched).length,
    unmatchedSuppliers: [...unmatched.entries()]
      .map(([name, v]) => ({ name, rows: v.rows, materials: [...v.materials].slice(0, 5) }))
      .sort((a, b) => b.rows - a.rows),
    invoiceSupplierOptions,
    sampleRows: rows.slice(0, 30),
  }
}

export async function previewGradeImport(
  buf: Buffer,
  bindings: GradeBinding[] = []
): Promise<GradeImportSummary> {
  const { year, rows, invoiceSupplierOptions } = await buildGradeImport(buf, bindings)
  return summarizeGradeRows(year, rows, invoiceSupplierOptions)
}

export async function importGradeRows(
  buf: Buffer,
  actor: { id: number; name: string },
  bindings: GradeBinding[] = []
): Promise<{
  year: number
  totalRows: number
  matchedSupplierRows: number
  matchedMaterialRows: number
  unmatchedSuppliers: GradeImportSummary["unmatchedSuppliers"]
}> {
  const { year, rows, invoiceSupplierOptions } = await buildGradeImport(buf, bindings)
  const preview = summarizeGradeRows(year, rows, invoiceSupplierOptions)
  await prisma.$transaction(async (tx) => {
    await tx.supplierMaterialGrade.deleteMany({ where: { year } })
    await tx.supplierMaterialGrade.createMany({
      data: rows.map((r) => ({
        year: r.year,
        category: r.category,
        companyMaterial: r.companyMaterial,
        subCategory: r.subCategory,
        supplierMaterial: r.supplierMaterial,
        material: r.material,
        materialKey: r.materialKey,
        supplierRaw: r.supplierRaw,
        supplierName: r.supplierName,
        supplierId: r.supplierId,
        invoiceSupplier: r.invoiceSupplier,
        originalGrade: r.originalGrade,
        grade: r.grade,
        totalScore: r.totalScore,
        note: r.note,
      })),
    })
    await tx.auditLog.create({
      data: {
        entity: "supplier_material_grade",
        entityId: String(year),
        action: "import",
        actorId: actor.id,
        actorName: actor.name,
        before: "{}",
        after: JSON.stringify({
          year,
          rows: rows.length,
          matchedSupplierRows: rows.filter((r) => r.invoiceSupplier).length,
          matchedMaterialRows: rows.filter((r) => r.materialMatched).length,
          invoiceSupplierOptions: invoiceSupplierOptions.length,
        }),
      },
    })
  })
  return {
    year,
    totalRows: preview.totalRows,
    matchedSupplierRows: preview.matchedSupplierRows,
    matchedMaterialRows: preview.matchedMaterialRows,
    unmatchedSuppliers: preview.unmatchedSuppliers,
  }
}
