import type { Metadata } from "next"

import { getNavItem } from "@/components/app-shell/data"
import { Chart as Chart1 } from "@/components/blocks/chart-1/components/chart"
import { Chart as Chart27 } from "@/components/blocks/chart-27/components/chart"
import { Chart as Chart6 } from "@/components/blocks/chart-6/components/chart"
import { TreasuryGridView as DataGrid2 } from "@/components/blocks/data-grid-expansion-2/components/data-grid-view"
import { MostCalledAgents } from "@/components/blocks/dashboard-4/components/dashboard"
import { SupplyStarMap } from "@/components/blocks/flow-4/components/supply-star-map"
import { AnalysisTabs } from "@/features/purchase-analysis/analysis-tabs"
import { toCategoryPeriods, toChart6Data, toKpiPeriods, toMethodLines, toSupplierRows } from "@/features/purchase-analysis/adapters"
import { YearFilter } from "@/features/purchase-analysis/year-filter"
import { getPurchaseAnalysis } from "@/lib/purchase-analysis"
import { getStarMapData } from "@/lib/star-map"

const PAGE = getNavItem("/analysis/procurement")

export const metadata: Metadata = {
  title: PAGE.title,
  description: PAGE.description,
}

// 采购分析：顶部用 ReUI chart-1 模块原样（它自带示例数据，未接本库）→ 月度走势(2/3)+采购方式(1/3)
// → 供应商排行(1/3)+付款条件(2/3)。下面三块读本库台账两张表。
export default async function PnlPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; view?: string }>
}) {
  const { year, view } = await searchParams
  // 供应星图视图：整块 flow-4 画布（自带周期切换/面包屑/KPI 行），不取报表数据。
  if (view === "starmap") {
    // 供应星图数据走新库实时聚合（lib/star-map.ts），不再读静态快照。
    const star = await getStarMapData().catch(() => null)
    return (
      <div className="flex min-h-0 w-full flex-1 flex-col gap-3">
        <AnalysisTabs active="starmap" />
        {star ? (
          <SupplyStarMap data={star} />
        ) : (
          <div className="text-muted-foreground flex min-h-64 w-full items-center justify-center text-sm">
            供应星图数据暂不可用（数据源连接失败）。
          </div>
        )}
      </div>
    )
  }
  const data = await getPurchaseAnalysis(year).catch(() => null)

  if (!data) {
    return (
      <div className="text-muted-foreground flex min-h-64 w-full items-center justify-center text-sm">
        采购分析数据暂不可用（数据源连接失败）。
      </div>
    )
  }

  return (
    <div className="flex w-full flex-1 flex-col items-start gap-4">
      <AnalysisTabs active="report" year={year} />
      <Chart1
        {...toKpiPeriods(data)}
        title="采购概览"
        footerExtra={<YearFilter years={data.years} year={data.year} />}
      />

      {/* 甜甜圈在左：chart-27 内部要 ≥672px（@2xl 容器断点）才排成「左图右表」。
          ⛔ 6:6 在 1440 下扣掉 255px 侧栏只剩 565px，7:5 也只有 661px，都过不了断点。
          实测（2026-12-04 五种布局 CDP 实拍）：8:4 在 1440 给到 758px 才稳过。
          ⛔ 但 iPad 横屏 1133 触发 lg 后 8:4 会把左卡压到 553px，反而塌回上下堆叠，
          右卡只剩 269px。所以 lg~xl(1024~1280) 之间走单列（卡片满宽 ~838px 自然过断点），
          只到 xl(1280) 以上才用 8:4。 */}
      <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 lg:col-span-12 xl:col-span-8">
          <Chart27 data={toCategoryPeriods(data)} />
        </div>
        <div className="min-w-0 lg:col-span-12 xl:col-span-4">
          <Chart6 data={toChart6Data(data)} hideEmptyMetrics />
        </div>
      </div>

      {/* 采购方式构成：data-grid-expansion-2，父行 = 采购方式，子行 = 该方式下的品类。
          默认收起，点行首箭头展开。 */}
      <div className="w-full">
        <DataGrid2 lines={toMethodLines(data)} summaryMode />
      </div>

      {/* 供应商排行：dashboard-4 的 Most Called Agents 卡，数据换成本库供应商。
          金额按万元进圆环条，条长按第一名归一。 */}
      <div className="w-full">
        <MostCalledAgents rows={toSupplierRows(data.suppliers)} />
      </div>
    </div>
  )
}
