import type { Metadata } from "next"

import { Chart } from "@/components/blocks/solution-crm-1/chart"
import { DealsDataGridView } from "@/components/blocks/solution-crm-1/data-grid-view"

export const metadata: Metadata = {
  title: "供应商管理 · Margin",
}

/**
 * 供应商管理 CRM-1 版式预览（假数据）。
 * 版式照 ReUI solution-crm-1：三张 KPI 卡 + 密集数据表。
 * 数据源是 data.tsx 里的假供应商，仅用于确认版式，未接真实 269 家。
 */
export default function PreviewSuppliersCrm1Page() {
  return (
    <div className="supplier-crm1-preview flex w-full flex-col gap-6">
      <Chart />
      <DealsDataGridView />
    </div>
  )
}
