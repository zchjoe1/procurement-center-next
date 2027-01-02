"use client"

import { useCallback, type ReactNode } from "react"

import { AuditLogBase } from "./audit-log-base"
import { createSupplierColumns } from "./supplier-columns"
import { type AuditEvent } from "./data"
import { SupplierEventSheet } from "./supplier-event-sheet"

/**
 * 供应商管理页的 AuditLog 包装：把原生块的数据源换成真供应商事件，
 * 列换成真实供应商字段。块本身不改；台账页仍直接用 <AuditLog />。
 */
export function SupplierAuditLog({
  events,
  signalModules,
  summaryStrip,
  initialSearch,
  canEditSupplier = false,
  headerActions,
}: {
  events: AuditEvent[]
  /** 供应商页用自己的两块业务模块替换审计语义的趋势图与队列。 */
  signalModules?: { left: ReactNode; right: ReactNode }
  /** 供应商页：列表上方的整宽摘要条带（档案健康度），展开后是原两块面板。 */
  summaryStrip?: ReactNode
  /** 全局搜索跳转带入的初始搜索词。 */
  initialSearch?: string
  /** 只有 admin 能看到抽屉里的「编辑」入口（写操作试点）。 */
  canEditSupplier?: boolean
  /** 列表标题栏右侧的操作入口（如年度评审表导入）。 */
  headerActions?: ReactNode
}) {
  const columnFactory = useCallback(() => createSupplierColumns(), [])
  // 首屏事件已瘦身；打开某家抽屉前按其 id 取回明细（年度分材料金额 / 近5年 / 资质 / 考察）。
  const resolveEventDetail = useCallback(
    async (
      event: AuditEvent
    ): Promise<Partial<NonNullable<AuditEvent["supplier"]>> | null> => {
      const id = event.supplier?.id
      if (!id) return null
      const res = await fetch(`/api/suppliers/${encodeURIComponent(id)}`, {
        cache: "no-store",
      })
      if (!res.ok) return null
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; supplier?: Partial<NonNullable<AuditEvent["supplier"]>> }
        | null
      return data?.ok && data.supplier ? data.supplier : null
    },
    []
  )

  return (
    <AuditLogBase
      initialEvents={events}
      columnFactory={columnFactory}
      outcomeLabels={{ success: "定点", denied: "非定点", failed: "待完善" }}
      signalModules={signalModules}
      summaryStrip={summaryStrip}
      initialSearch={initialSearch}
      supplierView
      showNewEntry={false}
      canEditSupplier={canEditSupplier}
      headerActions={headerActions}
      resolveEventDetail={resolveEventDetail}
      SheetComponent={SupplierEventSheet}
    />
  )
}
