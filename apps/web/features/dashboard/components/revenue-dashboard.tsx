"use client"

import type { ChartDataPayload } from "./revenue/data"
import type { HomeStockTrendPayload } from "@/lib/home-stock-trend"
import type { HomeKpiTrendPayload } from "@/lib/home-kpi-trend"
import type { HomeQualitySummary } from "@/lib/quality-data"
import type { CertPayload } from "@/features/dashboard/ops-types"
import type { HomeKpiPayload } from "./kpi/home-kpi-types"
import { REFERENCE_MONTH } from "./kpi/data"
import { KpiRow } from "./kpi/kpi-row"
import { SalesControl } from "./sales-control"

/**
 * Margin's finance dashboard, from ReUI dashboard-7, re-pointed at the
 * procurement centre:
 *
 *   KPI row        ← solution-bookings-4 (kpi/)
 *   analytics row  ← chart-9 (采购趋势) + solution-travel-2 (Margin summary)
 *                    供应商资质上下竖排在同一右栏（缺货模块已按用户要求移除）
 *
 * 2026-12-13: the stockout chart was removed; supplier certificates moved
 * from the bottom row into the analytics row's 19rem rail.
 * 2026-11-28: the analytics row's summary reads stubbed quality figures;
 * real data comes later, without touching the block's layout.
 */

export function RevenueDashboard({
  kpiInitial,
  trendInitial,
  stockTrendInitial,
  kpiTrendInitial,
  qualitySummaryInitial,
  certInitial,
}: {
  /** 服务端预取的四卡数据；null 表示取数失败，客户端自己 fetch 兜底。 */
  kpiInitial?: HomeKpiPayload | null
  /** 服务端预取的采购趋势数据；null 或未传时 chart-9 保持原 demo。 */
  trendInitial?: ChartDataPayload | null
  /** 服务端预取的库存趋势数据；null 或未传时 chart-36 保持原 demo。 */
  stockTrendInitial?: HomeStockTrendPayload | null
  /** 服务端预取的 KPI 迷你趋势数据；null 时相应卡趋势留空。 */
  kpiTrendInitial?: HomeKpiTrendPayload | null
  /** 服务端预取的本月亮点质量数据；null 时卡片显示错误态，不用假数据。 */
  qualitySummaryInitial?: HomeQualitySummary | null
  /** 服务端预取的资质到期数据；null 时卡片挂载后自行 fetch 兜底。 */
  certInitial?: CertPayload | null
}) {
  return (
    <div className="w-full bg-background text-foreground">
      {/* The KPI row's breakpoints read this container, as on the block's board. */}
      <div className="@container/board flex w-full flex-col gap-4">
        {/* Metrics */}
        <KpiRow
          month={REFERENCE_MONTH}
          state="ready"
          initialData={kpiInitial}
          trendData={kpiTrendInitial}
        />

        {/* Analytics */}
        <SalesControl
          trendData={trendInitial}
          stockTrendData={stockTrendInitial}
          qualityData={qualitySummaryInitial}
          kpiInitial={kpiInitial}
          certInitial={certInitial}
        />
      </div>
    </div>
  )
}
