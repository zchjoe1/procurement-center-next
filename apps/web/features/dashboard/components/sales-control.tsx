import { memo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { ChartLine } from "lucide-react"
import { toast } from "sonner"

import { Chart } from "@/components/blocks/chart-36/components/chart"
import {
  Frame,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"

import { downloadCsv, rowsToCsv } from "./export-csv"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON } from "./icons"
import { PanelEmpty } from "./summary/surface-states"
import type { HomeStockTrendPayload } from "@/lib/home-stock-trend"
import type { HomeQualitySummary } from "@/lib/quality-data"
import type { ChartDataPayload } from "./revenue/data"
import { RevenueChart } from "./revenue/revenue-chart"
import { SupplierCerts } from "./supplier-certs"
import { MarginSummary } from "./summary/margin-summary"
import type { CertPayload } from "@/features/dashboard/ops-types"
import type { HomeKpiPayload } from "./kpi/home-kpi-types"
import type { QualitySummaryPayload } from "./summary/quality-types"

/** 取数失败时的空壳：state="failed" 下不渲染内容，只用于满足组件契约。 */
const EMPTY_QUALITY_FOR_VIEW: Omit<QualitySummaryPayload, "mom" | "momPartial"> = {
  period: "",
  prevPeriod: "",
  rate: 0,
  prevRate: 0,
  diff: 0,
  pass: 0,
  fail: 0,
  batches: 0,
  categories: [],
  categoryTotalBatches: 0,
  lowest: null,
  failBatches: [],
  fetchedAt: "",
}

/**
 * 取数失败时的空态壳：沿用同尺寸 ReUI Frame + 现有 PanelEmpty，
 * 不回退模板自带的模拟数据，也不自创新样式。
 */
function ChartUnavailable({ title }: { title: string }) {
  return (
    <Frame spacing="default" stacked>
      <FrameHeader className="flex-row items-center gap-2.5">
        <IconTile variant="frame" size="sm" aria-hidden="true">
          <ChartLine />
        </IconTile>
        <FrameTitle>{title}</FrameTitle>
      </FrameHeader>
      <FramePanel className="flex min-h-64 flex-col justify-center">
        <PanelEmpty
          className="py-8"
          title="数据暂不可用"
          description="真实数据加载后显示在这里。"
        />
      </FramePanel>
    </Frame>
  )
}

/**
 * The analytics row: the revenue chart (ReUI chart-9) and the stock chart
 * (ReUI chart-36) side by side in the left column, beside the margin summary
 * (ReUI solution-travel-2's trip summary) in the 19rem rail. 布局保持 ReUI
 * 原版；2026-12-01 按老板要求把库存量趋势图加回首页，两图并存
 * （chart-9 + chart-36），同日把「本月亮点」从 quality-stub 假数据换成
 * 服务端预取的真质量数据（采购额环比沿用首页 KPI 真值）。
 */
export const SalesControl = memo(function SalesControl({
  trendData,
  stockTrendData,
  qualityData,
  kpiInitial,
  certInitial,
}: {
  /** 首页采购趋势的真数据；null 时显示中文空态，不回退 demo 假数据。 */
  trendData?: ChartDataPayload | null
  /** 首页库存趋势的真数据；null 时显示中文空态，不回退 demo 假数据。 */
  stockTrendData?: HomeStockTrendPayload | null
  /** 服务端预取的质量真数据；null 时摘要显示错误态，不回退假数据。 */
  qualityData?: HomeQualitySummary | null
  /** 首页 KPI 真值，提供采购额环比 mom/momPartial。 */
  kpiInitial?: HomeKpiPayload | null
  /** 服务端预取的资质到期数据；null 时资质卡自己 fetch。 */
  certInitial?: CertPayload | null
}) {
  const router = useRouter()

  // 质量取数与采购额取数各管一段：mom 属采购口径，从 KPI 真值带进来，
  // 不重复查库，也不再读 quality-stub。
  const qualityMetrics: QualitySummaryPayload | null = qualityData
    ? {
        ...qualityData,
        mom: kpiInitial?.mom ?? 0,
        momPartial: kpiInitial?.momPartial ?? false,
      }
    : null

  const openDetail = useCallback(() => {
    router.push("/analysis/quality")
  }, [router])

  const openFailures = useCallback(() => {
    router.push("/analysis/quality?view=variance")
  }, [router])

  function exportSummary() {
    const q = qualityMetrics
    if (!q) {
      toast.error("质量数据不可用", {
        description: "请稍后重试。",
        icon: TOAST_ERROR_ICON,
      })
      return
    }
    const rows = [
      ["期间", "质量合格率", "上月", "合格批", "不合格批", "检测批"],
      [
        q.period,
        `${q.rate}%`,
        `${q.prevRate}%`,
        q.pass,
        q.fail,
        q.batches,
      ],
      [],
      ["品类", "累计批次", "合格率"],
      ...q.categories.map((c) => [c.name, c.batches, `${c.rate}%`]),
    ]
    const name = `quality-summary-${q.period}.csv`
    downloadCsv(name, rowsToCsv(rows))
    toast.success("摘要已导出", {
      description: name,
      icon: TOAST_SUCCESS_ICON,
    })
  }

  /** The clipboard can refuse: an unfocused page, a blocked permission. */
  function copyText(text: string, title: string) {
    const write =
      navigator.clipboard?.writeText(text) ??
      Promise.reject(new Error("No clipboard"))
    write.then(
      () =>
        toast.success(title, { description: text, icon: TOAST_SUCCESS_ICON }),
      () =>
        toast.error("复制失败", {
          description: "浏览器阻止了剪贴板访问。",
          icon: TOAST_ERROR_ICON,
        })
    )
  }

  return (
    <section
      // 桌面 2×2：左列上下两图各占一行，右栏「本月亮点 / 资质到期提醒」各跟
      // 同排左图同高（每行高度由更高的那一块决定），所以两卡分别与
      // 采购趋势、库存趋势上下对齐；窄屏按 DOM 顺序堆叠（两图在上、两卡在下）。
      className="grid min-w-0 gap-4 @[53rem]/board:grid-cols-[minmax(0,1fr)_19rem]"
      aria-label="Revenue analytics"
    >
      <div className="min-w-0 @[53rem]/board:col-start-1 @[53rem]/board:row-start-1">
        {/* 换回 ReUI chart-9 原版视觉；真实数据可用时只换数据源，失败给空态。 */}
        {trendData ? (
          <RevenueChart data={trendData} />
        ) : (
          <ChartUnavailable title="采购趋势" />
        )}
      </div>
      {/* chart-36 是 ReUI 原版块，自带 Frame 头 / KPI 条 / 图 / 流水条，
          标题用自带的「库存趋势」；wrapper 仅标记原版块供测试识别，不改视觉。 */}
      <div
        className="min-w-0 @[53rem]/board:col-start-1 @[53rem]/board:row-start-2"
        data-reui-block="chart-36"
      >
        {stockTrendData ? (
          <Chart data={stockTrendData} />
        ) : (
          <ChartUnavailable title="库存趋势" />
        )}
      </div>
      <div className="grid min-w-0 gap-4 [&>*]:min-w-0 @[53rem]/board:col-start-2 @[53rem]/board:row-start-1">
        <MarginSummary
          metrics={
            qualityMetrics ?? {
              ...EMPTY_QUALITY_FOR_VIEW,
              mom: kpiInitial?.mom ?? 0,
              momPartial: kpiInitial?.momPartial ?? false,
            }
          }
          state={qualityMetrics ? "ready" : "failed"}
          onOpenFailures={openFailures}
          onOpenDetail={openDetail}
          onExport={exportSummary}
          onCopy={copyText}
        />
      </div>
      <div className="grid min-w-0 gap-4 [&>*]:min-w-0 @[53rem]/board:col-start-2 @[53rem]/board:row-start-2">
        <SupplierCerts initial={certInitial} />
      </div>
    </section>
  )
})
