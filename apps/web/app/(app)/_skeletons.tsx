import {
  Frame,
  FrameFooter,
  FrameHeader,
  FramePanel,
} from "@/components/reui/frame"
import { Skeleton } from "@/components/ui/skeleton"

/**
 * 业务页的骨架屏零件。Next 的 loading.tsx 只负责「这一段在取数」，
 * 所以骨架必须铺在真实布局里（统计卡的位置放卡、表格的位置放表），
 * 不用居中的 spinner —— 那会让整页先塌成一行字再跳回来。
 *
 * 2026-12-21：撤掉全局 (app)/loading.tsx（它把首页 4 张大卡铺到所有页面），
 * 只在下面这些路由各自挂贴合的骨架；其余页面不配骨架（保留旧页直到新页就绪）。
 */

/** 一排统计卡：卡数、每卡两行的节奏与页面一致。 */
export function StatsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <Frame key={index} dense spacing="sm">
          <FramePanel className="flex flex-col gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-6 w-20" />
          </FramePanel>
        </Frame>
      ))}
    </div>
  )
}

/** 一张表：工具条一行 + 表头 + N 行，行高与 DataGrid 的 48px 对齐。 */
export function TableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <Frame dense spacing="default" className="w-full">
      <FramePanel className="flex items-center justify-between gap-3">
        <Skeleton className="h-4 w-32" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-7 w-20" />
        </div>
      </FramePanel>
      <FramePanel className="p-0">
        <div className="flex items-center gap-4 border-b px-4 py-2.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-16" />
        </div>
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex items-center gap-4 border-b px-4 py-3.5 last:border-b-0">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3.5 w-56" />
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
        ))}
      </FramePanel>
    </Frame>
  )
}

function RowsSkeleton({ rows, cols = 5 }: { rows: number; cols?: number }) {
  return (
    <div className="w-full">
      <div className="flex items-center gap-4 border-b px-4 py-2.5">
        {Array.from({ length: cols }, (_, i) => (
          <Skeleton key={i} className={i === 0 ? "h-3 w-20" : "h-3 flex-1"} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-4 border-b px-4 py-3.5 last:border-b-0">
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton
              key={c}
              className={c === 0 ? "h-3.5 w-24" : c === cols - 1 ? "h-5 w-14 rounded-full" : "h-3.5 flex-1"}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

/** 库存（原材料/成品）：ProjectBudget 的真实结构 —— 标题栏 + 4 张指标卡 + 工具条 + 表。 */
export function InventorySkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <div className="flex w-full flex-1 items-start justify-center md:min-h-120 md:basis-0">
      <Frame dense variant="default" spacing="default" className="@container/budget w-full">
        <FrameHeader className="flex-row items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3 w-64" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-8 w-28" />
          </div>
        </FrameHeader>
        <div className="grid grid-cols-2 gap-3 @3xl/budget:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="bg-muted/30 flex flex-col gap-2 rounded-lg border p-3">
              <div className="flex items-start gap-3">
                <Skeleton className="size-8" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-2.5 w-20" />
                  <Skeleton className="h-4.5 w-28" />
                  <Skeleton className="h-3.5 w-32" />
                </div>
                <Skeleton className="h-8 w-16" />
              </div>
              <Skeleton className="h-1.5 w-full" />
              <Skeleton className="h-2 w-28" />
            </div>
          ))}
        </div>
        <FramePanel className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <Skeleton className="h-8 w-56" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-8 w-20" />
            </div>
          </div>
          <div className="border-t">
            <RowsSkeleton rows={rows} cols={6} />
          </div>
        </FramePanel>
        <FrameFooter>
          <div className="flex items-center justify-between px-4 py-2">
            <Skeleton className="h-3 w-36" />
            <Skeleton className="h-4 w-24" />
          </div>
        </FrameFooter>
      </Frame>
    </div>
  )
}

/** 采购分析（默认视图）：概览卡 + 双图(8:4) + 展开表 + 供应商排行卡。 */
export function AnalysisProcurementSkeleton() {
  return (
    <div className="flex w-full flex-1 flex-col items-start gap-4">
      <Frame dense spacing="default" className="@container w-full">
        <FrameHeader className="flex-row items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-3 w-56" />
          </div>
          <Skeleton className="h-7 w-20" />
        </FrameHeader>
        <FramePanel className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-3 w-28" />
            </div>
          ))}
        </FramePanel>
      </Frame>
      <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 lg:col-span-12 xl:col-span-8">
          <Frame dense spacing="default" className="w-full">
            <FrameHeader>
              <Skeleton className="h-4 w-28" />
            </FrameHeader>
            <FramePanel className="h-80">
              <Skeleton className="h-full w-full" />
            </FramePanel>
          </Frame>
        </div>
        <div className="min-w-0 lg:col-span-12 xl:col-span-4">
          <Frame dense spacing="default" className="w-full">
            <FrameHeader>
              <Skeleton className="h-4 w-28" />
            </FrameHeader>
            <FramePanel className="h-80">
              <Skeleton className="h-full w-full" />
            </FramePanel>
          </Frame>
        </div>
      </div>
      <TableSkeleton rows={6} />
      <Frame dense spacing="default" className="w-full">
        <FrameHeader>
          <Skeleton className="h-4 w-36" />
        </FrameHeader>
        <FramePanel className="flex flex-col gap-3">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-3.5 w-28 shrink-0" />
              <Skeleton className="h-3.5 flex-1" />
              <Skeleton className="h-3.5 w-12 shrink-0" />
            </div>
          ))}
        </FramePanel>
      </Frame>
    </div>
  )
}

/** 质量分析：整页一张大图 + 明细表。 */
export function AnalysisQualitySkeleton() {
  return (
    <div className="flex w-full flex-1 flex-col items-center gap-4">
      <Frame dense spacing="default" className="w-full">
        <FrameHeader className="flex-row items-center justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-3 w-48" />
          </div>
          <Skeleton className="h-7 w-24" />
        </FrameHeader>
        <FramePanel className="p-4">
          <div className="grid h-72 grid-cols-1 gap-4 md:grid-cols-2">
            <Skeleton className="h-full w-full" />
            <Skeleton className="h-full w-full" />
          </div>
        </FramePanel>
      </Frame>
      <TableSkeleton rows={10} />
    </div>
  )
}

/** 年度计划：概览卡 + 分类汇总图 + 明细表。 */
export function PlanReportSkeleton() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <Frame dense spacing="default" className="@container w-full min-w-0">
        <FrameHeader className="flex-row items-center justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3 w-52" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-7 w-24" />
          </div>
        </FrameHeader>
        <FramePanel className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-3 w-28" />
            </div>
          ))}
        </FramePanel>
      </Frame>
      <Frame dense spacing="default" className="w-full">
        <FrameHeader>
          <Skeleton className="h-4 w-32" />
        </FrameHeader>
        <FramePanel className="h-80">
          <Skeleton className="h-full w-full" />
        </FramePanel>
      </Frame>
      <TableSkeleton rows={10} />
    </div>
  )
}

/** 台账记录：4 张统计卡 + 健康条 + 单据明细（页签/搜索/筛选 + 表）。 */
export function LedgerRecordsSkeleton() {
  return (
    <div className="flex w-full flex-1 flex-col items-start gap-4">
      <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Frame key={i} dense spacing="sm">
            <FramePanel className="flex flex-col gap-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-3 w-20" />
            </FramePanel>
          </Frame>
        ))}
      </div>
      <Frame dense className="w-full">
        <FramePanel className="flex flex-wrap items-center gap-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-3 w-24" />
        </FramePanel>
      </Frame>
      <Frame className="w-full" dense spacing="sm">
        <FrameHeader>
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-48" />
          </div>
        </FrameHeader>
        <FramePanel className="p-0">
          <div className="flex items-center gap-5 px-4 pt-3 pb-2.5">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-16" />
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t px-4 py-2.5">
            <Skeleton className="h-8 w-[280px]" />
            <Skeleton className="h-8 w-24" />
          </div>
          <RowsSkeleton rows={10} cols={6} />
        </FramePanel>
      </Frame>
    </div>
  )
}

/** 供应商档案：4 张 KPI 卡 + 健康/覆盖/缺口区块 + 审计记录表。 */
export function SuppliersSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Frame key={i} dense spacing="sm">
            <FramePanel className="flex flex-col gap-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-6 w-20" />
            </FramePanel>
          </Frame>
        ))}
      </div>
      {/* 档案健康度条带默认收起成一行，展开明细才出两块面板；骨架不预占展开高度。 */}
      <Frame dense className="w-full">
        <FramePanel className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <Skeleton className="hidden size-10 @2xl:block" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-3 w-48" />
          <Skeleton className="ml-auto h-7 w-20" />
        </FramePanel>
      </Frame>
      {/* 窄屏（<1024px）默认卡片视图，宽屏默认表格；骨架按同一断点切换，避免加载完跳形态。 */}
      <Frame dense spacing="default" className="w-full">
        <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3 max-sm:gap-x-1 max-sm:px-3">
          <Skeleton className="h-5 w-28" />
          <div className="ms-auto flex items-center gap-2 max-sm:gap-1">
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="size-7" />
            <Skeleton className="h-7 w-16" />
          </div>
        </FrameHeader>
        <FramePanel className="p-0">
          <div className="flex flex-wrap items-center gap-2 px-4 py-2.5">
            <Skeleton className="h-8 w-48 max-sm:w-full" />
            <Skeleton className="h-8 w-16" />
          </div>
          <div className="lg:hidden">
            <SupplierCardsSkeleton />
          </div>
          <div className="hidden border-t lg:block">
            <RowsSkeleton rows={6} cols={5} />
          </div>
        </FramePanel>
      </Frame>
    </div>
  )
}

/** 供应商档案窄屏卡片骨架：与 SupplierCards 同网格/同卡高，避免表格骨架→卡片跳变。 */
export function SupplierCardsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-2.5 py-2.5 lg:grid-cols-3 lg:gap-3 lg:p-3">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="bg-muted/30 flex min-w-0 flex-col gap-2.5 rounded-xl p-3 py-3 text-xs ring-1 ring-foreground/10"
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <Skeleton className="size-7 flex-none rounded-md" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3.5 w-32" />
            </div>
          </div>
          <div className="grid min-w-0 grid-cols-2 gap-2 rounded-lg bg-muted/40 px-3 py-2.5">
            <div className="flex flex-col gap-1">
              <Skeleton className="h-5 w-10" />
              <Skeleton className="h-3 w-7" />
            </div>
            <div className="flex flex-col gap-1 border-l pl-3.5">
              <Skeleton className="h-5 w-10" />
              <Skeleton className="h-3 w-7" />
            </div>
          </div>
          <Skeleton className="h-3.5 w-48" />
          <Skeleton className="h-3.5 w-56" />
        </div>
      ))}
    </div>
  )
}

/** 供应商地理分布：左省级分布图 + 右侧「数量前 6 / 省份详情」双卡。 */
export function SupplierMapSkeleton() {
  return (
    <div className="grid w-full grid-cols-1 gap-3 lg:h-[586px] lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_336px] lg:grid-rows-[minmax(0,1fr)]">
      <Frame dense variant="default" spacing="default" className="flex min-h-0 flex-col">
        <FrameHeader>
          <Skeleton className="h-4 w-28" />
        </FrameHeader>
        <FramePanel className="flex min-h-0 flex-1 flex-col p-0">
          <Skeleton className="h-72 w-full lg:h-full" />
        </FramePanel>
      </Frame>
      <div className="flex min-w-0 flex-col gap-3">
        <Frame dense variant="default" spacing="default" className="flex-none">
          <FrameHeader>
            <Skeleton className="h-4 w-20" />
          </FrameHeader>
          <FramePanel className="flex flex-col gap-2 p-1">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </FramePanel>
        </Frame>
        <Frame dense variant="default" spacing="default" className="flex min-h-0 flex-1 flex-col">
          <FrameHeader>
            <Skeleton className="h-4 w-24" />
          </FrameHeader>
          <FramePanel className="flex flex-col gap-2 p-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-4 w-full" />
            ))}
          </FramePanel>
        </Frame>
      </div>
    </div>
  )
}

/** 供应商资质管理：4 张状态卡（同轮播断点）+ 证件明细表。 */
export function SupplierCertSkeleton() {
  return (
    <div className="@container flex min-w-0 flex-col gap-3">
      <div className="no-scrollbar flex snap-x snap-mandatory scroll-smooth items-stretch gap-4 overflow-x-auto @2xl:grid @2xl:grid-cols-4 @2xl:snap-none @2xl:overflow-visible">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="bg-muted/30 flex w-64 shrink-0 flex-col gap-2 rounded-xl p-3 @2xl:w-auto"
          >
            <div className="flex items-center gap-2">
              <Skeleton className="size-7" />
              <Skeleton className="h-3 w-16" />
            </div>
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-3 w-40" />
          </div>
        ))}
      </div>
      <Frame dense variant="default" spacing="default" className="w-full">
        <FrameHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-7" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-56" />
            </div>
          </div>
          <Skeleton className="h-7 w-20" />
        </FrameHeader>
        <FramePanel className="p-0">
          <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-20" />
          </div>
          <RowsSkeleton rows={10} cols={6} />
        </FramePanel>
      </Frame>
    </div>
  )
}

/** 检测明细整页：四格概览 + 左栏批次信息/检测矩阵 + 右栏超标/近期批次/检测信息。 */
export function QualityDetailSkeleton() {
  return (
    <div className="@container flex w-full flex-col gap-4">
      <Frame dense spacing="default" className="w-full">
        <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-3 w-64" />
          </div>
          <Skeleton className="h-7 w-20" />
        </FrameHeader>
        <FramePanel className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-3 w-24" />
            </div>
          ))}
        </FramePanel>
      </Frame>
      <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 @4xl:col-span-2">
          <Frame dense spacing="default" className="w-full">
            <FrameHeader><Skeleton className="h-4 w-24" /></FrameHeader>
            <FramePanel className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="flex flex-col gap-1.5">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-4 w-24" />
                </div>
              ))}
            </FramePanel>
          </Frame>
          <Frame dense spacing="default" className="w-full">
            <FrameHeader><Skeleton className="h-4 w-28" /></FrameHeader>
            <FramePanel className="p-0"><RowsSkeleton rows={8} cols={5} /></FramePanel>
          </Frame>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {[24, 20, 24].map((_, i) => (
            <Frame key={i} dense spacing="default" className="w-full">
              <FrameHeader><Skeleton className="h-4 w-24" /></FrameHeader>
              <FramePanel className="flex flex-col gap-2">
                {Array.from({ length: 3 }, (__, j) => (
                  <Skeleton key={j} className="h-4 w-full" />
                ))}
              </FramePanel>
            </Frame>
          ))}
        </div>
      </div>
    </div>
  )
}
