import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"

import { Frame, FramePanel, FrameTitle } from "@/components/reui/frame"
import { QualityDetailView } from "@/components/blocks/solution-agents-3/components/quality-detail"
import { Button } from "@/components/ui/button"
import {
  getMaterialStandard,
  getQualityBatchDetail,
  getRecentBatches,
  QualityDetailError,
} from "@/lib/quality-data"

// 检测明细整页：从质量分析的批次表点物料名进来，按委托号实时问 LIMS 桥。
// 详情进的是路由而不是抽屉 —— 样品一多，横表在抽屉里挤不下。
// 桥慢（一次可能十几秒），所以路由带 loading.tsx，先出骨架不白屏。

export const dynamic = "force-dynamic"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ entrustNo: string }>
}): Promise<Metadata> {
  const { entrustNo } = await params
  return {
    title: `检测明细 ${decodeURIComponent(entrustNo)}`,
    description: "单条委托的检测项、样品实测值与判定。",
  }
}

function DetailUnavailable({
  entrustNo,
  reason,
}: {
  entrustNo: string
  reason: string
}) {
  return (
    <div className="flex w-full flex-1 items-start justify-center">
      <Frame stacked spacing="sm" className="w-full">
        <FramePanel className="flex flex-col items-center gap-2 px-6 py-12 text-center">
          <FrameTitle className="tabular-nums">{entrustNo}</FrameTitle>
          <p className="text-sm font-medium">这条委托读不到明细</p>
          <p className="max-w-[52ch] text-xs leading-relaxed text-muted-foreground">
            {reason}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            nativeButton={false}
            render={<Link href="/analysis/quality" />}
          >
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            返回质量分析
          </Button>
        </FramePanel>
      </Frame>
    </div>
  )
}

export default async function EntrustDetailPage({
  params,
}: {
  params: Promise<{ entrustNo: string }>
}) {
  const { entrustNo } = await params
  const batch = decodeURIComponent(entrustNo)

  let detail
  try {
    detail = await getQualityBatchDetail(batch)
  } catch (error) {
    // 桥里确实没有这条委托 → 真 404；桥挂了/编号不合法仍留在本页说明原因。
    if (error instanceof QualityDetailError && error.status === 404) notFound()
    return (
      <DetailUnavailable
        entrustNo={batch}
        reason={error instanceof Error ? error.message : "未知错误"}
      />
    )
  }

  // 上下文与参照标准都在老系统/库里现取，取不到就不显示，不编。
  const [standard, history] = await Promise.all([
    getMaterialStandard(detail.sampleName).catch(() => null),
    getRecentBatches(detail.sampleName).catch(() => []),
  ])

  return (
    <div className="flex w-full flex-1 flex-col items-center">
      <QualityDetailView
        detail={detail}
        standard={standard}
        history={history}
      />
    </div>
  )
}
