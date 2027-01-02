import {
  type AuditEvent,
  type Outcome,
} from "@/features/transactions/components/data-types"
import { supplierSummaryOf } from "@/features/transactions/components/supplier-summary"
import type { SupplierDetails, SupplierRecord } from "@/lib/supplier-data"

/**
 * 真实供应商 → ReUI solution-dev-ops-2 审计事件结构。
 * 块本身一行不改（表格 / 图表 / 详情面板全 registry 原生），只换数据源。
 *
 * 口径（全部来自真实库，不编数）：
 * - id      = 供应商编号（SUP-<库 id>）
 * - at      = 真实建档时间 supplier.created_at；缺失时退回模板基准日仅供
 *             内部排序占位，列表/卡片/详情一律显示「未记录」
 * - actor   = 联系人（映射到已有 actor，姓名由 summary 承载真值）
 * - action  = supplier.record（统一动作名，不编造业务动作）
 * - outcome = 已定点 → success；非定点 → denied
 * - resource= 供应商档案，name=供应商名，id=库 id
 * - summary = 真实分级 / 资质 / 考察 / 定点 / 联系人 / 地址
 * - 其余审计专有字段（ip / session / request / trace / auth）留模板占位值，
 *   不参与供应商业务口径。
 */

const REFERENCE_AT = "2026-11-04T14:12:08Z"
const SUMMARY_ACTOR = "supplier"

/** 供应商编号取自库 id，保证与档案面板一一对应。 */
const eventIdOf = (row: SupplierRecord) => `SUP-${row.id}`

export function supplierToEvent(row: SupplierRecord, details?: SupplierDetails): AuditEvent {
  const outcome: Outcome = row.designated === "已定点" ? "success" : "denied"
  const summary = supplierSummaryOf(row)

  return {
    id: eventIdOf(row),
    at: row.createdAt || REFERENCE_AT,
    actorId: SUMMARY_ACTOR,
    action: "已建档",
    category: "access",
    resource: { type: "account", name: row.name, id: String(row.id) },
    environment: "us",
    source: "import",
    ip: "—",
    authMethod: "service_key",
    sessionId: "—",
    requestId: "—",
    traceId: "—",
    outcome,
    summary,
    supplier: {
      id: String(row.id),
      name: row.name,
      grade: row.grade,
      designated: row.designated,
      version: row.version,
      certCount: row.certCount,
      visitCount: row.visitCount,
      expiringSoon: row.expiringSoon,
      contact: row.contact,
      phone: row.phone,
      address: row.address,
      materials: row.materials,
      createdAt: row.createdAt,
      yearSupplyCents: row.yearSupplyCents ?? 0,
      yearInvoiceCount: row.yearInvoiceCount ?? 0,
      yearMaterials: row.yearMaterials ?? [],
      yearMaterialAmounts: row.yearMaterialAmounts ?? [],
      yearTotals: row.yearTotals ?? [],
      materialGrades: details?.materialGrades ?? {},
      certs: (details?.certs ?? []).map((cert) => ({
        id: cert.id,
        type: cert.type,
        name: cert.name,
        certNo: cert.certNo,
        expiryDate: cert.expiryDate,
        expired: cert.expired,
        expiring: cert.expiring,
        filename: cert.filename,
      })),
      surveys: (details?.surveys ?? []).map((doc) => ({
        id: doc.id,
        type: doc.type,
        name: doc.name,
        filename: doc.filename,
      })),
      visits: (details?.visits ?? []).map((visit) => ({
        id: visit.id,
        visitDate: visit.visitDate,
        title: visit.title,
      })),
    },
  }
}

export function suppliersToEvents(
  rows: SupplierRecord[],
  details?: Record<string, SupplierDetails>
): AuditEvent[] {
  return rows.map((row) => supplierToEvent(row, details?.[row.id]))
}

/**
 * 首屏瘦身（性能审计 A2）：去掉仅抽屉详情才用的五块重字段
 * （年度分材料金额 / 近 5 年合计 / 资质明细 / 过程资料明细 / 考察明细），
 * 列表、筛选、排序、导出所需字段（含 yearMaterials、summary、certCount 等）保留。
 * 抽屉打开时由 GET /api/suppliers/[id] 按需补回同一口径的完整数据。
 */
export function slimSupplierEvents(events: AuditEvent[]): AuditEvent[] {
  return events.map((event) => {
    if (!event.supplier) return event
    const supplier = { ...event.supplier }
    delete supplier.yearMaterialAmounts
    delete supplier.yearTotals
    delete supplier.certs
    delete supplier.surveys
    delete supplier.visits
    return { ...event, supplier }
  })
}

/**
 * 删除供应商后从本地列表移除对应行。event.id 形如 `SUP-<supplierId>`，
 * 不能用 supplier.id 直接比 event.id，必须比 event.supplier.id。
 */
export function withoutSupplierEvent(
  events: AuditEvent[],
  supplierId: string
): AuditEvent[] {
  return events.filter((event) => event.supplier?.id !== supplierId)
}
