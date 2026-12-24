"use client"

import { ShieldAlert, TriangleAlertIcon } from "lucide-react"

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

import type { QualityDetail } from "@/lib/quality-data"
import { summarizeMatrix } from "./data"

// 超标清单：矩阵里横着找红格太费眼，这里直接把「哪一项、超了几件、最差值多少」
// 列出来。没有超标的项不列；整批都合格时给一句结论，不留空白卡。

export function QualityFailures({ detail }: { detail: QualityDetail }) {
  const summary = summarizeMatrix(detail)

  return (
    <Frame stacked spacing="sm" dense className="w-full">
      <FrameHeader>
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile size="sm" aria-hidden="true">
            <ShieldAlert />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>超标清单</FrameTitle>
            <FrameDescription className="hidden truncate sm:block">
              {summary.failCells > 0
                ? `${summary.failures.length} 个检测项共 ${summary.failCells} 处超出标准`
                : summary.measured === 0
                  ? "还没有实测值，暂不能判定"
                  : summary.undecidedCells > 0
                    ? `${summary.undecidedCells} 个实测值未判定，未发现超标`
                    : "全部检测项都在标准范围内"}
            </FrameDescription>
          </div>
        </div>
      </FrameHeader>

      <FramePanel className="p-0 shadow-none!">
        {summary.failures.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-muted-foreground">
            {summary.measured === 0
              ? "还没有实测值"
              : summary.undecidedCells > 0
                ? "未发现超标项"
                : "没有超标项"}
          </p>
        ) : (
          summary.failures.map((failure, index) => (
            <div key={failure.name}>
              <div className="flex items-start justify-between gap-3 px-3 py-2.5">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5 truncate text-sm font-medium">
                    <TriangleAlertIcon
                      className="size-3.5 shrink-0 text-destructive"
                      aria-hidden="true"
                    />
                    {failure.name}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    标准 {failure.standard}
                  </span>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <Badge variant="destructive-light">
                    {failure.count} 件超标
                  </Badge>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    最差 {failure.worst}
                  </span>
                </div>
              </div>
              {index < summary.failures.length - 1 ? <Separator /> : null}
            </div>
          ))
        )}
      </FramePanel>
    </Frame>
  )
}
