"use client"

import Link from "next/link"
import { ChevronRightIcon, ClipboardCheck } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Separator } from "@/components/ui/separator"

import type { RecentBatch } from "@/lib/quality-data"
import { verdictBadge } from "./data"

// 同物料近期批次：明细页的上下文 —— 这次不合格是个例，还是这批货普遍如此。
// 每一行都能点到那一次的明细页，横向对比只看判定和日期。

export function QualityHistory({
  material,
  batches,
}: {
  material: string
  batches: RecentBatch[]
}) {
  if (batches.length === 0) return null

  return (
    <Frame stacked spacing="sm" dense className="w-full">
      <FrameHeader>
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile size="sm" aria-hidden="true">
            <ClipboardCheck />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>同物料近期批次</FrameTitle>
            <FrameDescription className="hidden truncate sm:block">
              「{material}」最近 {batches.length} 批的判定。
            </FrameDescription>
          </div>
        </div>
      </FrameHeader>

      <FramePanel className="p-0 shadow-none!">
        {batches.map((batch, index) => {
          const badge = verdictBadge(batch.verdict)
          return (
            <div key={batch.entrustNo}>
              <Link
                href={`/analysis/quality/entrust/${encodeURIComponent(batch.entrustNo)}`}
                prefetch={false}
                className="flex items-center gap-2 px-3 py-2.5 outline-none hover:bg-muted/40 focus-visible:bg-muted/40"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-medium tabular-nums">
                  {batch.entrustNo}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {batch.testDate || "—"}
                </span>
                <Badge variant={badge.variant}>{badge.label}</Badge>
                <ChevronRightIcon
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </Link>
              {index < batches.length - 1 ? <Separator /> : null}
            </div>
          )
        })}
      </FramePanel>
    </Frame>
  )
}
