import type { Metadata } from "next"
import { Suspense } from "react"

import { getNavItem } from "@/components/app-shell/data"
import { Chart } from "@/components/blocks/chart-21/components/chart"
import { TreasuryGridView as OriginalCashFlowTable } from "@/features/cash-flow/components/lines-original/data-grid-view"
import {
  getQualityOverview,
  qualityUnavailable,
} from "@/lib/quality-data"

import { AnalysisQualitySkeleton } from "../../_skeletons"

const PAGE = getNavItem("/analysis/quality")

export const metadata: Metadata = {
  title: PAGE.title,
  description: PAGE.description,
}

// 质量分析正式页：ReUI chart-21（cash-flow 同款块）质量语义版。
// 页头 → 4 KPI → 合格率/批次趋势 → 不合格原因构成；中文已固化进 block 源码。
// SSR 直接吃老采购中心的真实检测数据；失败时组件显示「—」，不回落演示数据。
// 骨架放在页面内 Suspense：段级 loading.tsx 会让子路由（检测明细详情）
// 变成流式响应，notFound() 只能回 200。
async function QualityOverview() {
  const data = await getQualityOverview().catch(() => qualityUnavailable())
  return (
    <div className="flex w-full flex-1 flex-col items-center gap-4">
      <Chart data={data} />
      <OriginalCashFlowTable data={data} />
    </div>
  )
}

export default function BudgetsPage() {
  return (
    <Suspense fallback={<AnalysisQualitySkeleton />}>
      <QualityOverview />
    </Suspense>
  )
}
