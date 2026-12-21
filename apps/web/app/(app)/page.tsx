import type { Metadata } from "next"

import { getNavItem } from "@/components/app-shell/data"
import { RevenueDashboard } from "@/features/dashboard/components/revenue-dashboard"
import { getCertAlerts } from "@/lib/cert-alerts"
import { getHomeKpi } from "@/lib/home-kpi"
import { getHomeKpiTrend } from "@/lib/home-kpi-trend"
import { getHomeProcurementTrend } from "@/lib/home-procurement-trend"
import { getHomeStockTrend } from "@/lib/home-stock-trend"
import { getHomeQualitySummary } from "@/lib/quality-data"

const PAGE = getNavItem("/")

export const metadata: Metadata = {
  title: PAGE.title,
  description: PAGE.description,
}

// ReUI Dashboard 7, relocated to features/dashboard/. The block's page.tsx
// wrapped it in its own <main> with page padding; inside the shell the inset is
// the <main> and the shell pads the page, so the route renders the dashboard
// alone.
//
// The block's visible title went with its page header on 2026-11-11, and the
// breadcrumb names the page. The h1 stays for screen readers and the document
// outline, named as every other page's is, from its nav item.
export default async function DashboardPage() {
  // 服务端并行预取首页两块真数据，首帧就是真实高度，不再从骨架跳到内容。
  // 各自 .catch 降级：取数失败时传 null，交给客户端组件走原来的 fetch/错误态，
  // 不让整页白屏。
  const [
    kpiInitial,
    trendInitial,
    stockTrendInitial,
    kpiTrendInitial,
    qualitySummaryInitial,
    certInitial,
  ] = await Promise.all([
    getHomeKpi().catch(() => null),
    // 采购趋势真数据；失败时传 null，chart-9 回退到原 demo，整页不受影响。
    getHomeProcurementTrend().catch(() => null),
    // 库存趋势真数据；失败时传 null，chart-36 回退到原 demo。
    getHomeStockTrend().catch(() => null),
    // KPI 卡迷你趋势真数据；失败时传 null，相应卡趋势留空。
    getHomeKpiTrend().catch(() => null),
    // 本月亮点质量真数据；失败时传 null，卡片显示「质量数据不可用」，
    // ⛔ 不回退 quality-stub 假数据。
    getHomeQualitySummary().catch(() => null),
    // 资质到期预警：服务端预取后传 prop，首屏不再等客户端二次请求（P2-4）。
    getCertAlerts().catch(() => null),
  ])
  return (
    <>
      <h1 className="sr-only">{PAGE.title}</h1>
      <RevenueDashboard
        kpiInitial={kpiInitial}
        trendInitial={trendInitial}
        stockTrendInitial={stockTrendInitial}
        kpiTrendInitial={kpiTrendInitial}
        qualitySummaryInitial={qualitySummaryInitial}
        certInitial={certInitial}
      />
    </>
  )
}
