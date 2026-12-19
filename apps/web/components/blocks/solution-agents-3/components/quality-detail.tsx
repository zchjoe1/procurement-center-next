import type {
  MaterialStandard,
  QualityDetail,
  RecentBatch,
} from "@/lib/quality-data"

import { QualityBatchInfo } from "./quality-batch-info"
import { QualityFailures } from "./quality-failures"
import { QualityHeader } from "./quality-header"
import { QualityHistory } from "./quality-history"
import { QualityInfo } from "./quality-info"
import { QualityMatrix } from "./quality-matrix"
import { QualityOverview } from "./quality-overview"

// 一块委托的检测全貌，区块与老版采购中心的单批详情页对齐，并补上结论层：
// 顶部四格概览（ReUI stats-12 骨架，与标准明细统一）→ 左栏「批次信息 / 检测明细（样品 × 检测项
// 矩阵）」→ 右栏「超标清单 / 同物料近期批次 / 检测信息 / 参照标准」。
// 外框沿用 ReUI solution-agents-3（单条记录详情页）的页头 + 两栏骨架。

export function QualityDetailView({
  detail,
  standard,
  history = [],
}: {
  detail: QualityDetail
  standard: MaterialStandard | null
  history?: RecentBatch[]
}) {
  return (
    <div className="@container flex w-full flex-col gap-4">
      <QualityHeader detail={detail} />

      <QualityOverview detail={detail} />

      <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 @4xl:col-span-2">
          <QualityBatchInfo detail={detail} />
          <QualityMatrix detail={detail} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <QualityFailures detail={detail} />
          <QualityHistory material={detail.sampleName} batches={history} />
          <QualityInfo detail={detail} standard={standard} />
        </div>
      </div>
    </div>
  )
}
