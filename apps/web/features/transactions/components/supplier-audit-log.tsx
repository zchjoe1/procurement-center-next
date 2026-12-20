"use client"

import { useCallback, type ReactNode } from "react"

import { AuditLog } from "./audit-log"
import { createSupplierColumns } from "./supplier-columns"
import { type AuditEvent } from "./data"

/**
 * 供应商管理页的 AuditLog 包装：把原生块的数据源换成真供应商事件，
 * 列换成真实供应商字段。块本身不改；台账页仍直接用 <AuditLog />。
 */
export function SupplierAuditLog({
  events,
  signalModules,
  summaryStrip,
  canEditSupplier = false,
}: {
  events: AuditEvent[]
  /** 供应商页用自己的两块业务模块替换审计语义的趋势图与队列。 */
  signalModules?: { left: ReactNode; right: ReactNode }
  /** 供应商页：列表上方的整宽摘要条带（档案健康度），展开后是原两块面板。 */
  summaryStrip?: ReactNode
  /** 只有 admin 能看到抽屉里的「编辑」入口（写操作试点）。 */
  canEditSupplier?: boolean
}) {
  const columnFactory = useCallback(() => createSupplierColumns(), [])

  return (
    <AuditLog
      initialEvents={events}
      columnFactory={columnFactory}
      outcomeLabels={{ success: "定点", denied: "非定点", failed: "待完善" }}
      signalModules={signalModules}
      summaryStrip={summaryStrip}
      supplierView
      showNewEntry={false}
      canEditSupplier={canEditSupplier}
    />
  )
}
