import { Prisma } from "@prisma/client"

import { prisma } from "@/lib/db"
import { ensureRecentInvoiceSuppliers } from "@/lib/supplier-auto-import"
import { getSupplierAliasMap } from "@/lib/supplier-alias"
import { certNoOf } from "@/lib/supplier-certs"

/**
 * 供应商管理取数：直读本地 supplier / supplier_doc / supplier_visit。
 * 口径全部来自真实库，不为填充版式编数：
 * - 分级 = supplier.category（A/B/C，空为「未分级」）
 * - 定点 = supplier.status（已定点/非定点）
 * - 资质数 = supplier_doc 里该供应商未替代的证件数
 * - 考察报告数 = supplier_visit 里按名字关联的行数
 * - 到期预警 = 30 天内到期的未被替代证件数（同 cert-alerts 口径）
 * - details 给行详情抽屉：资质列表 + 考察记录，全部真实行
 */

export type SupplierGrade = "A级" | "B级" | "C级" | "未分级"
export type SupplierDesignation = "已定点" | "非定点"

export interface SupplierCertItem {
  id: number
  type: string
  name: string
  /** 证号从 note 里解析，解析不到为空串 */
  certNo: string
  expiryDate: string
  /** 30 天内到期（含已过期） */
  expiring: boolean
  /** 到期日已过 */
  expired: boolean
  /** 原件相对路径（suppliers/…）；空串表示没有原件 */
  filename: string
}

/** 过程资料（调查表 / 考察报告 / 自查报告等，无有效期概念，保留原件标题）。 */
export interface SupplierSurveyItem {
  id: number
  type: string
  name: string
  /** 原件相对路径（suppliers/…）；空串表示没有原件 */
  filename: string
}

export interface SupplierVisitItem {
  id: number
  visitDate: string
  title: string
  conclusion: string
  rating: number
}

export interface SupplierRecord {
  id: string
  name: string
  grade: SupplierGrade
  materials: string
  contact: string
  phone: string
  address: string
  certCount: number
  visitCount: number
  designated: SupplierDesignation
  expiringSoon: number
  /** 乐观锁版本号（编辑用） */
  version: number
  /** 建档时间（ISO）；历史数据是 2026-12-07 基线，不是真实建档日 */
  createdAt: string
  /** 今年采购发票价税合计（分），按 purchase_invoice.ym 会计期间汇总 */
  yearSupplyCents?: number
  /** 今年采购发票张数（按 invoice_no 去重） */
  yearInvoiceCount?: number
  /** 近 5 年（含今年）供应过的材料名（按金额降序、去重）；无发票时为空数组 */
  yearMaterials?: string[]
  /** 近 5 年各材料采购额（分），与 yearMaterials 同序 */
  yearMaterialAmounts?: { name: string; cents: number }[]
  /** 近 5 年（含今年）逐年供货额（分），年份倒序；无发票年份为 0 */
  yearTotals?: { year: number; cents: number }[]
}

export interface SupplierDetails {
  certs: SupplierCertItem[]
  /** 过程资料明细；与 certs 分开，保证资质数/到期统计口径不变 */
  surveys?: SupplierSurveyItem[]
  visits: SupplierVisitItem[]
  /** 年度评审表导入的「材料键 → 评定等级」，按供方 × 材料唯一 */
  materialGrades?: Record<string, { grade: string; year: number }>
}

export interface SupplierStats {
  total: number
  designated: number
  expiringSoon: number
  /** 未被替代的资质证件总数（含已过期；有效 = 总数 - 已过期） */
  certDocs: number
  /** 其中到期日已过 */
  certExpired: number
  gradeCounts: { grade: SupplierGrade; n: number }[]
  /** 有地址的家数（其余是「地址待完善」） */
  withAddress: number
}

export interface SupplierInitial {
  stats: SupplierStats
  rows: SupplierRecord[]
  details: Record<string, SupplierDetails>
}

const DAY_MS = 24 * 60 * 60 * 1000

function gradeOf(raw: string): SupplierGrade {
  const value = String(raw ?? "").trim().toUpperCase()
  if (value === "A" || value === "A级") return "A级"
  if (value === "B" || value === "B级") return "B级"
  if (value === "C" || value === "C级") return "C级"
  return "未分级"
}

function expiringIn(dateStr: string) {
  const expiry = Date.parse(dateStr)
  if (Number.isNaN(expiry)) return false
  const left = Math.ceil((expiry - Date.now()) / DAY_MS)
  return left <= 30
}

export interface SupplierCoverage {
  /** 供应商总数 */
  total: number
  /** 定点家数 */
  designated: number
  /** 定点里至少有一张未被替代 cert 的家数 */
  designatedWithCert: number
  /** 定点里有考察记录的家数 */
  designatedWithVisit: number
  /** 定点里地址非空的家数 */
  designatedWithAddress: number
  /** 定点里联系人非空的家数 */
  designatedWithContact: number
  /** 未分级 + 无地址 + 无联系人的家数（几乎是同一批） */
  nameOnly: number
  /** 至少有一张 cert 的供应商家数（全量） */
  certCoverage: number
  /** 有考察记录的供应商家数（全量） */
  visitCoverage: number
}

/**
 * 两个模块的取数：定点档案覆盖与资料缺口。
 * 全部直读库，不用估算；定点判定沿用 supplier.status（与档案页一致）。
 */
export async function getSupplierCoverage(): Promise<SupplierCoverage> {
  await ensureRecentInvoiceSuppliers()
  const [suppliers, docs, visits] = await Promise.all([
    prisma.supplier.findMany({
      select: { id: true, name: true, status: true, category: true, address: true, contact: true },
    }),
    prisma.supplierDoc.findMany({
      where: { docKind: "cert", supersededAt: "" },
      select: { supplierId: true },
    }),
    prisma.supplierVisit.findMany({ select: { supplier: true } }),
  ])

  const certIds = new Set(docs.map((doc) => doc.supplierId))
  // 考察记录按名字关联；只算能匹配到供应商表的名字，避免把查无此人的
  // 旧考察名字算进「有考察记录」的家数（列表的考察列本来就是按名字匹配）。
  const supplierNames = new Set(suppliers.map((row) => row.name))
  const visitNames = new Set(
    visits
      .map((visit) => visit.supplier)
      .filter((name) => supplierNames.has(name))
  )
  const designated = suppliers.filter((row) => row.status === "已定点")

  return {
    total: suppliers.length,
    designated: designated.length,
    designatedWithCert: designated.filter((row) => certIds.has(row.id)).length,
    designatedWithVisit: designated.filter((row) => visitNames.has(row.name)).length,
    designatedWithAddress: designated.filter((row) => row.address.trim() !== "").length,
    designatedWithContact: designated.filter((row) => row.contact.trim() !== "").length,
    nameOnly: suppliers.filter(
      (row) => !row.category.trim() && !row.address.trim() && !row.contact.trim()
    ).length,
    certCoverage: certIds.size,
    visitCoverage: visitNames.size,
  }
}

/**
 * 生产库容错：新版生产库还没跑 prisma db push，supplier 表缺 created_at /
 * version 两列。Prisma 的 findMany()（无 select）会 SELECT 全部声明列而抛
 * P2022，导致供应商页整页落到错误态。
 *
 * 策略：先完整查（本地库行为不变），捕获「列不存在」后用只取生产库既有列
 * 的白名单重查，缺失列降级为 createdAt=null / version=0（展示层已有「未记录」
 * 兜底）。用模块级标志记住缺列状态，避免每次请求都先抛一次错误。
 * 编辑接口（PATCH）仍被 ALLOW_SUPPLIER_WRITES 开关挡在 503，不在此修复范围。
 */
let supplierColumnsMissing = false
let supplierCreatedAtMissing = false

const SUPPLIER_BASE_SELECT = {
  id: true,
  name: true,
  category: true,
  status: true,
  designated: true,
  materials: true,
  address: true,
  phone: true,
  contact: true,
} as const

const SUPPLIER_SELECT_WITH_CREATED_AT = {
  ...SUPPLIER_BASE_SELECT,
  createdAt: true,
} as const

function isMissingColumnError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2022"
  ) || (error instanceof Error && /does not exist in the current database/.test(error.message))
}

async function findSuppliersForRead() {
  if (!supplierColumnsMissing) {
    try {
      return await prisma.supplier.findMany()
    } catch (error) {
      if (!isMissingColumnError(error)) throw error
      supplierColumnsMissing = true
    }
  }
  // 生产库形状：只取既有列，缺 version 给默认值；created_at 若存在就照常
  // 带上（本地库有该列、只缺 version），连 created_at 都没有时再降级为 null。
  if (!supplierCreatedAtMissing) {
    try {
      const rows = await prisma.supplier.findMany({
        select: SUPPLIER_SELECT_WITH_CREATED_AT,
      })
      return rows.map((row) => ({ ...row, version: 0 }))
    } catch (error) {
      if (!isMissingColumnError(error)) throw error
      supplierCreatedAtMissing = true
    }
  }
  const rows = await prisma.supplier.findMany({ select: SUPPLIER_BASE_SELECT })
  return rows.map((row) => ({ ...row, version: 0, createdAt: null }))
}

async function findSupplierByIdForRead(id: number) {
  if (!supplierColumnsMissing) {
    try {
      return await prisma.supplier.findUnique({ where: { id } })
    } catch (error) {
      if (!isMissingColumnError(error)) throw error
      supplierColumnsMissing = true
    }
  }
  if (!supplierCreatedAtMissing) {
    try {
      const row = await prisma.supplier.findUnique({
        where: { id },
        select: SUPPLIER_SELECT_WITH_CREATED_AT,
      })
      return row ? { ...row, version: 0 } : null
    } catch (error) {
      if (!isMissingColumnError(error)) throw error
      supplierCreatedAtMissing = true
    }
  }
  const row = await prisma.supplier.findUnique({
    where: { id },
    select: SUPPLIER_BASE_SELECT,
  })
  return row ? { ...row, version: 0, createdAt: null } : null
}

const INVOICE_BASE_FILTER =
  "(COALESCE(src,'') != 'nc' OR COALESCE(nc_status,'') IN ('2','3'))"

/**
 * 按供应商汇总的采购发票：今年金额/张数 + 近 5 年材料与逐年供货额。
 * 金额/张数口径与采购分析「供应商 TOP」一致：purchase_invoice、BASE_FILTER、ym 前缀；
 * 材料与逐年供货额统一用近 5 年（year-4..year），与「近 5 年供货额」同口径。
 * 按供应商名精确匹配（与考察记录同规则）；发票表里查不到名称的档案记 0。
 * 生产库若还没同步发票表/列，降级为空（金额显示「—」），不拖垮供应商页。
 */
async function getYearSupplyBySupplier(year: number) {
  type YearSupply = {
    cents: number
    docs: number
    materials: string[]
    materialAmounts: { name: string; cents: number }[]
    totals: { year: number; cents: number }[]
  }
  const empty = new Map<string, YearSupply>()
  const firstYear = year - 4
  const blankTotals = () =>
    Array.from({ length: 5 }, (_, i) => ({ year: year - i, cents: 0 }))
  try {
    const [sums, materialRows, yearRows, aliasMap] = await Promise.all([
      prisma.$queryRawUnsafe<
        { name: string; cents: bigint | number; docs: bigint | number }[]
      >(
        `SELECT supplier AS name, SUM(total_amount_cents) AS cents,
                COUNT(DISTINCT invoice_no) AS docs
           FROM purchase_invoice
          WHERE ${INVOICE_BASE_FILTER} AND ym LIKE ? AND supplier <> ''
          GROUP BY supplier`,
        `${year}-%`
      ),
      prisma.$queryRawUnsafe<
        { name: string; material: string; cents: bigint | number }[]
      >(
        `SELECT supplier AS name, material_name AS material,
                SUM(total_amount_cents) AS cents
           FROM purchase_invoice
          WHERE ${INVOICE_BASE_FILTER} AND supplier <> ''
            AND substr(ym, 1, 4) BETWEEN ? AND ?
            AND material_name <> ''
          GROUP BY supplier, material_name
          ORDER BY cents DESC`,
        String(firstYear),
        String(year)
      ),
      prisma.$queryRawUnsafe<
        { name: string; year: string; cents: bigint | number }[]
      >(
        `SELECT supplier AS name, substr(ym, 1, 4) AS year,
                SUM(total_amount_cents) AS cents
           FROM purchase_invoice
          WHERE ${INVOICE_BASE_FILTER} AND supplier <> ''
            AND substr(ym, 1, 4) BETWEEN ? AND ?
          GROUP BY supplier, substr(ym, 1, 4)`,
        String(firstYear),
        String(year)
      ),
      getSupplierAliasMap(),
    ])
    // 别名优先：发票抬头先归到绑定的档案供应商；未绑定的按原名。
    const canonical = (name: string) => aliasMap.get(name) ?? name
    const ensureEntry = (key: string): YearSupply => {
      let entry = map.get(key)
      if (!entry) {
        entry = {
          cents: 0,
          docs: 0,
          materials: [],
          materialAmounts: [],
          totals: blankTotals(),
        }
        map.set(key, entry)
      }
      return entry
    }
    const map = new Map<string, YearSupply>()
    for (const row of sums) {
      const entry = ensureEntry(canonical(row.name))
      entry.cents += Number(row.cents ?? 0)
      entry.docs += Number(row.docs ?? 0)
    }
    for (const row of materialRows) {
      const entry = ensureEntry(canonical(row.name))
      const cents = Number(row.cents ?? 0)
      const existing = entry.materialAmounts.find((item) => item.name === row.material)
      if (existing) {
        existing.cents += cents
      } else {
        entry.materials.push(row.material)
        entry.materialAmounts.push({ name: row.material, cents })
      }
    }
    for (const row of yearRows) {
      const entry = ensureEntry(canonical(row.name))
      const slot = entry.totals.find((item) => String(item.year) === row.year)
      if (slot) slot.cents += Number(row.cents ?? 0)
    }
    return map
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!isMissingColumnError(error) && !/no such table|no such column/i.test(message)) {
      throw error
    }
    return empty
  }
}

export async function getSupplierInitial(): Promise<SupplierInitial> {
  await ensureRecentInvoiceSuppliers()
  const supplyYear = new Date().getFullYear()
  const [suppliers, docs, visits, yearSupply] = await Promise.all([
    findSuppliersForRead(),
    // 资质数取所有有效 cert（到期日可为空）；到期预警才需要到期日。
    prisma.supplierDoc.findMany({
      where: { supersededAt: "", docKind: "cert" },
      orderBy: [{ expiryDate: "asc" }, { id: "asc" }],
      select: {
        id: true,
        supplierId: true,
        type: true,
        name: true,
        note: true,
        expiryDate: true,
        filename: true,
      },
    }),
    prisma.supplierVisit.findMany({
      orderBy: [{ visitDate: "desc" }, { id: "desc" }],
      select: {
        id: true,
        supplier: true,
        visitDate: true,
        title: true,
        conclusion: true,
        rating: true,
      },
    }),
    getYearSupplyBySupplier(supplyYear),
  ])

  const certBySupplier = new Map<number, { count: number; expiring: number }>()
  const details: Record<string, SupplierDetails> = {}
  for (const doc of docs) {
    const entry = certBySupplier.get(doc.supplierId) ?? { count: 0, expiring: 0 }
    entry.count += 1
    if (expiringIn(doc.expiryDate)) entry.expiring += 1
    certBySupplier.set(doc.supplierId, entry)

    const key = String(doc.supplierId)
    details[key] ??= { certs: [], visits: [] }
    details[key].certs.push({
      id: doc.id,
      type: doc.type ?? "",
      name: doc.name || doc.type || "资质",
      certNo: certNoOf(doc.note) ?? "",
      expiryDate: doc.expiryDate ?? "",
      expiring: expiringIn(doc.expiryDate),
      expired: doc.expiryDate ? Date.parse(doc.expiryDate) < Date.now() : false,
      filename: (doc.filename ?? "").trim(),
    })
  }

  const visitsByName = new Map<string, SupplierVisitItem[]>()
  for (const visit of visits) {
    const list = visitsByName.get(visit.supplier) ?? []
    list.push({
      id: visit.id,
      visitDate: visit.visitDate ?? "",
      title: visit.title ?? "",
      conclusion: visit.conclusion ?? "",
      rating: visit.rating ?? 0,
    })
    visitsByName.set(visit.supplier, list)
  }

  const rows: SupplierRecord[] = suppliers.map((s) => {
    const cert = certBySupplier.get(s.id) ?? { count: 0, expiring: 0 }
    const key = String(s.id)
    const supplierVisits = visitsByName.get(s.name) ?? []
    details[key] ??= { certs: [], visits: [] }
    details[key].visits = supplierVisits
    return {
      id: key,
      name: s.name,
      grade: gradeOf(s.category),
      materials: s.materials || "—",
      contact: s.contact || "—",
      phone: s.phone || "—",
      address: s.address || "",
      certCount: cert.count,
      visitCount: supplierVisits.length,
      designated: s.status === "已定点" ? "已定点" : "非定点",
      expiringSoon: cert.expiring,
      version: s.version,
      createdAt: s.createdAt ? s.createdAt.toISOString() : "",
      yearSupplyCents: yearSupply.get(s.name)?.cents ?? 0,
      yearInvoiceCount: yearSupply.get(s.name)?.docs ?? 0,
      yearMaterials: yearSupply.get(s.name)?.materials ?? [],
      yearMaterialAmounts: yearSupply.get(s.name)?.materialAmounts ?? [],
      yearTotals: yearSupply.get(s.name)?.totals ?? [],
    }
  })

  // 按数据丰富度排序：有资质/有考察/已定点的在前，避免首屏全是空记录。
  rows.sort(
    (a, b) =>
      b.certCount + b.visitCount - (a.certCount + a.visitCount) ||
      Number(b.designated === "已定点") - Number(a.designated === "已定点") ||
      a.name.localeCompare(b.name, "zh-CN")
  )

  const gradeCounts = (["A级", "B级", "C级", "未分级"] as SupplierGrade[]).map(
    (grade) => ({ grade, n: rows.filter((r) => r.grade === grade).length })
  )

  return {
    stats: {
      total: rows.length,
      designated: rows.filter((r) => r.designated === "已定点").length,
      expiringSoon: docs.filter((d) => expiringIn(d.expiryDate)).length,
      certDocs: docs.length,
      certExpired: docs.filter(
        (d) => d.expiryDate !== "" && Date.parse(d.expiryDate) < Date.now()
      ).length,
      gradeCounts,
      withAddress: rows.filter((r) => r.address.trim() !== "").length,
    },
    rows,
    details,
  }
}

async function getYearSupplyForSingleSupplier(
  supplierId: number,
  supplierName: string,
  year: number
) {
  const firstYear = year - 4
  const totals = Array.from({ length: 5 }, (_, i) => ({
    year: year - i,
    cents: 0,
  }))
  const empty = {
    cents: 0,
    docs: 0,
    materials: [] as string[],
    materialAmounts: [] as { name: string; cents: number }[],
    totals,
  }

  // 与 getYearSupplyBySupplier 口径一致：本家名 + 绑到本家的别名；
  // 若本家名被显式绑为其它供应商的别名，则发票归属那家而非本家。
  const [ownAliases, selfAlias] = await Promise.all([
    prisma.supplierAlias
      .findMany({ where: { supplierId }, select: { alias: true } })
      .catch(() => [] as { alias: string }[]),
    prisma.supplierAlias
      .findUnique({ where: { alias: supplierName }, select: { supplierId: true } })
      .catch(() => null),
  ])
  const nameSet = new Set<string>()
  if (!selfAlias || selfAlias.supplierId === supplierId) {
    if (supplierName) nameSet.add(supplierName)
  }
  for (const row of ownAliases) {
    if (row.alias) nameSet.add(row.alias)
  }
  const names = [...nameSet]
  if (names.length === 0) return empty

  const placeholders = names.map(() => "?").join(",")
  try {
    const [sumRows, materialRows, yearRows] = await Promise.all([
      prisma.$queryRawUnsafe<
        { cents: bigint | number | null; docs: bigint | number | null }[]
      >(
        `SELECT SUM(total_amount_cents) AS cents,
                COUNT(DISTINCT invoice_no) AS docs
           FROM purchase_invoice
          WHERE ${INVOICE_BASE_FILTER} AND ym LIKE ?
            AND supplier IN (${placeholders})`,
        `${year}-%`,
        ...names
      ),
      prisma.$queryRawUnsafe<
        { material: string; cents: bigint | number | null }[]
      >(
        `SELECT material_name AS material,
                SUM(total_amount_cents) AS cents
           FROM purchase_invoice
          WHERE ${INVOICE_BASE_FILTER}
            AND substr(ym, 1, 4) BETWEEN ? AND ?
            AND supplier IN (${placeholders})
            AND material_name <> ''
          GROUP BY material_name
          ORDER BY cents DESC`,
        String(firstYear),
        String(year),
        ...names
      ),
      prisma.$queryRawUnsafe<
        { year: string; cents: bigint | number | null }[]
      >(
        `SELECT substr(ym, 1, 4) AS year,
                SUM(total_amount_cents) AS cents
           FROM purchase_invoice
          WHERE ${INVOICE_BASE_FILTER}
            AND supplier IN (${placeholders})
            AND substr(ym, 1, 4) BETWEEN ? AND ?
          GROUP BY substr(ym, 1, 4)`,
        ...names,
        String(firstYear),
        String(year)
      ),
    ])

    const cents = Number(sumRows[0]?.cents ?? 0)
    const docs = Number(sumRows[0]?.docs ?? 0)
    const materials: string[] = []
    const materialAmounts: { name: string; cents: number }[] = []
    for (const row of materialRows) {
      materials.push(row.material)
      materialAmounts.push({ name: row.material, cents: Number(row.cents ?? 0) })
    }
    for (const row of yearRows) {
      const slot = totals.find((item) => String(item.year) === row.year)
      if (slot) slot.cents += Number(row.cents ?? 0)
    }
    return { cents, docs, materials, materialAmounts, totals }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!isMissingColumnError(error) && !/no such table|no such column/i.test(message)) {
      throw error
    }
    return empty
  }
}

/**
 * 单供应商详情取数（GET /api/suppliers/[id] 专用）：
 * 只查目标一家供应商的档案、证件、考察与发票聚合，避免每次打开抽屉都扫全表 269+ 家。
 */
export async function getSupplierDetailById(
  id: number
): Promise<{ row: SupplierRecord; details: SupplierDetails } | null> {
  const s = await findSupplierByIdForRead(id)
  if (!s) return null

  const supplyYear = new Date().getFullYear()
  const [docs, surveyDocs, visits, supply, gradeRows] = await Promise.all([
    prisma.supplierDoc.findMany({
      where: { supplierId: id, supersededAt: "", docKind: "cert" },
      orderBy: [{ expiryDate: "asc" }, { id: "asc" }],
      select: {
        id: true,
        supplierId: true,
        type: true,
        name: true,
        note: true,
        expiryDate: true,
        filename: true,
      },
    }),
    // 过程资料（调查表/考察报告等）无有效期，按最新上传在前；不计入资质数与到期预警。
    prisma.supplierDoc.findMany({
      where: { supplierId: id, supersededAt: "", docKind: "survey" },
      orderBy: [{ id: "desc" }],
      select: {
        id: true,
        type: true,
        name: true,
        filename: true,
      },
    }),
    prisma.supplierVisit.findMany({
      where: { supplier: s.name },
      orderBy: [{ visitDate: "desc" }, { id: "desc" }],
      select: {
        id: true,
        visitDate: true,
        title: true,
        conclusion: true,
        rating: true,
      },
    }),
    getYearSupplyForSingleSupplier(id, s.name, supplyYear),
    prisma.supplierMaterialGrade.findMany({
      where: { supplierId: id },
      select: { materialKey: true, grade: true, year: true },
      orderBy: [{ year: "desc" }, { id: "desc" }],
    }),
  ])

  let expiringSoon = 0
  const certs: SupplierCertItem[] = docs.map((doc) => {
    const expiring = expiringIn(doc.expiryDate)
    if (expiring) expiringSoon += 1
    return {
      id: doc.id,
      type: doc.type ?? "",
      name: doc.name || doc.type || "资质",
      certNo: certNoOf(doc.note) ?? "",
      expiryDate: doc.expiryDate ?? "",
      expiring,
      expired: doc.expiryDate ? Date.parse(doc.expiryDate) < Date.now() : false,
      filename: (doc.filename ?? "").trim(),
    }
  })

  const surveys: SupplierSurveyItem[] = surveyDocs.map((doc) => ({
    id: doc.id,
    type: doc.type ?? "",
    name: doc.name || doc.type || "过程资料",
    filename: (doc.filename ?? "").trim(),
  }))

  const visitItems: SupplierVisitItem[] = visits.map((visit) => ({
    id: visit.id,
    visitDate: visit.visitDate ?? "",
    title: visit.title ?? "",
    conclusion: visit.conclusion ?? "",
    rating: visit.rating ?? 0,
  }))

  const row: SupplierRecord = {
    id: String(s.id),
    name: s.name,
    grade: gradeOf(s.category),
    materials: s.materials || "—",
    contact: s.contact || "—",
    phone: s.phone || "—",
    address: s.address || "",
    certCount: certs.length,
    visitCount: visitItems.length,
    designated: s.status === "已定点" ? "已定点" : "非定点",
    expiringSoon,
    version: s.version,
    createdAt: s.createdAt ? s.createdAt.toISOString() : "",
    yearSupplyCents: supply.cents,
    yearInvoiceCount: supply.docs,
    yearMaterials: supply.materials,
    yearMaterialAmounts: supply.materialAmounts,
    yearTotals: supply.totals,
  }

  const materialGrades: Record<string, { grade: string; year: number }> = {}
  for (const g of gradeRows) {
    if (!materialGrades[g.materialKey]) {
      materialGrades[g.materialKey] = { grade: g.grade, year: g.year }
    }
  }

  return { row, details: { certs, surveys, visits: visitItems, materialGrades } }
}
