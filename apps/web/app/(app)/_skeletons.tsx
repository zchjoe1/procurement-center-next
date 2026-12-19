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

/**
 * 首页四张 KPI 卡专用骨架。
 *
 * 首页卡的结构与考察报告的统计卡差很多（实测 231px vs 96px），
 * 所以不能共用 StatsSkeleton——否则硬刷新时骨架 74px → 内容 231px 会跳一次。
 * 这里按首页 KpiTile 的真实三段铺：卡头（图标+标题+菜单）、卡身（主数字+
 * 描述+微图）、卡脚（两行分栏），用与真实卡相同的 Frame density。
 */
export function HomeKpiSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Array.from({ length: 4 }, (_, index) => (
        <Frame key={index} dense spacing="default" className="min-w-0">
          <FrameHeader className="flex-row items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Skeleton className="size-7 shrink-0" />
              <div className="flex min-w-0 flex-col gap-1.5">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
            <Skeleton className="size-5 shrink-0" />
          </FrameHeader>
          <FramePanel className="flex flex-col gap-2 overflow-visible">
            <div className="flex h-8 min-w-0 items-center gap-2.5">
              <Skeleton className="h-7 w-24" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-16 w-full" />
          </FramePanel>
          <FrameFooter className="grid grid-cols-2 gap-2">
            {Array.from({ length: 2 }, (_, i) => (
              <div key={i} className="flex min-w-0 items-baseline gap-1">
                <Skeleton className="h-2.5 w-12" />
                <Skeleton className="h-2.5 w-10" />
              </div>
            ))}
          </FrameFooter>
        </Frame>
      ))}
    </div>
  )
}

/** 一张表：工具条一行 + 表头 + N 行，行高与 DataGrid 的 48px 对齐。 */
export function TableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <Frame dense spacing="default">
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

/** 首页骨架：专用 KPI 卡（贴真实 231px 高度）+ 表。 */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <HomeKpiSkeleton />
      <TableSkeleton />
    </div>
  )
}
