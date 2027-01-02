import { prisma } from "./db"
import { designatedLabelOf } from "./supplier-designation"

/**
 * 供应商资质（supplier_doc）取数。
 *
 * 口径与 `/api/cert-alerts`、`lib/supplier-data.ts` 保持一致，不另起一套：
 * - 只取 `doc_kind='cert'`（排除调查评价表 survey）；
 * - 排除已被新证替代的行（`superseded_at` 非空）；
 * - `daysLeft = ceil((到期 - 现在) / 86400000)`，`<= 30` 天进入预警
 *   （含已过期，负数）；
 * - 没有到期日的证件照常列出，标为「无到期日」，不算预警也不算有效。
 */

const DAY_MS = 24 * 60 * 60 * 1000
const DUE_DAYS = 30

export type CertStatus = "expired" | "due" | "valid" | "noExpiry"

export interface CertRow {
  id: number
  /** 供应商 id（原件文件路由 /api/suppliers/[id]/docs/[docId]/file 用） */
  supplierId: number
  /** 供应商名（关联不到时给「（未登记）」） */
  supplier: string
  /** 原件相对路径（suppliers/…）；空串表示该证件没有文件 */
  filename: string
  /** 证件类型原文（营业执照 / ISO9001 …） */
  type: string
  /** 证件名称原文 */
  name: string
  /** 从 note 里提取的证书编号 / 统一社会信用代码；提取不到为 null */
  certNo: string | null
  issuedDate: string
  expiryDate: string
  /** 剩余天数；无到期日或日期非法为 null */
  daysLeft: number | null
  status: CertStatus
  designated: string
}

export interface SupplierCertData {
  rows: CertRow[]
  /** 未被替代的证件总数（含已过期） */
  total: number
  /** 已过期 */
  expired: number
  /** 30 天内到期（含今天，不含已过期） */
  due: number
  /** 正常有效 */
  valid: number
  /** 无到期日 */
  noExpiry: number
  /** 涉及的供应商家数 */
  suppliers: number
}

function daysLeftOf(dateStr: string): number | null {
  if (!dateStr) return null
  const t = Date.parse(dateStr)
  if (Number.isNaN(t)) return null
  return Math.ceil((t - Date.now()) / DAY_MS)
}

// 备注里的写法并不统一：可能带全/半角冒号、空格或没有冒号，也可能写「证书注册号」，
// 编号里偶有空格（如「FM 70107」）。统一容忍这些写法，优先取最先出现的编号类字段。
const CERT_NO =
  /(?:证书编号|证书注册号|统一社会信用代码)[：:\s]*([A-Za-z0-9][A-Za-z0-9-]*(?:[ \t]+[A-Za-z0-9-]+)?)/

export function certNoOf(note: string | null | undefined): string | null {
  const hit = String(note ?? "").match(CERT_NO)
  return hit ? hit[1] : null
}

export function statusOf(daysLeft: number | null): CertStatus {
  if (daysLeft === null) return "noExpiry"
  if (daysLeft < 0) return "expired"
  if (daysLeft <= DUE_DAYS) return "due"
  return "valid"
}

export async function getSupplierCerts(): Promise<SupplierCertData> {
  const docs = await prisma.supplierDoc.findMany({
    where: { docKind: "cert", supersededAt: "" },
    orderBy: [{ expiryDate: "asc" }, { id: "asc" }],
    select: {
      id: true,
      supplierId: true,
      type: true,
      name: true,
      note: true,
      issuedDate: true,
      expiryDate: true,
      filename: true,
    },
  })

  const supplierIds = [...new Set(docs.map((doc) => doc.supplierId))]
  const suppliers = supplierIds.length
    ? await prisma.supplier.findMany({
        where: { id: { in: supplierIds } },
        select: { id: true, name: true, status: true },
      })
    : []
  const supplierMap = new Map(suppliers.map((supplier) => [supplier.id, supplier]))

  const rows: CertRow[] = docs.map((doc) => {
    const daysLeft = daysLeftOf(doc.expiryDate)
    const supplier = supplierMap.get(doc.supplierId)
    return {
      id: doc.id,
      supplierId: doc.supplierId,
      supplier: supplier?.name || "（未登记）",
      filename: (doc.filename ?? "").trim(),
      type: doc.type ?? "",
      name: doc.name || doc.type || "资质",
      certNo: certNoOf(doc.note),
      issuedDate: doc.issuedDate ?? "",
      expiryDate: doc.expiryDate ?? "",
      daysLeft,
      status: statusOf(daysLeft),
      designated: supplier ? designatedLabelOf(supplier.status) : "",
    }
  })

  // 危险在前：已过期（越久越前）→ 30 天内（越近越前）→ 有效 → 无到期日。
  const ORDER: Record<CertStatus, number> = { expired: 0, due: 1, valid: 2, noExpiry: 3 }
  rows.sort((a, b) => {
    const byStatus = ORDER[a.status] - ORDER[b.status]
    if (byStatus !== 0) return byStatus
    if (a.daysLeft !== null && b.daysLeft !== null) return a.daysLeft - b.daysLeft
    return a.supplier.localeCompare(b.supplier, "zh-CN")
  })

  return {
    rows,
    total: rows.length,
    expired: rows.filter((row) => row.status === "expired").length,
    due: rows.filter((row) => row.status === "due").length,
    valid: rows.filter((row) => row.status === "valid").length,
    noExpiry: rows.filter((row) => row.status === "noExpiry").length,
    suppliers: supplierIds.length,
  }
}

/**
 * 资质上传的供应商下拉选项：取全量供应商（含尚无证件的新供应商），
 * 与 `/ledger/suppliers` 名称升序口径一致。
 */
export async function getSupplierOptions(): Promise<{ id: string; name: string }[]> {
  const rows = await prisma.supplier.findMany({ select: { id: true, name: true } })
  return rows
    .map((row) => ({ id: String(row.id), name: row.name }))
    .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"))
}
