"use client"

import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import type { QualityDetail } from "@/lib/quality-data"
import { verdictBadge } from "./data"
import { EditableDetailRow } from "./editable-detail-row"

// 批次信息：老版采购中心单批详情页的第一张卡，一行六列的登记信息
// （委托编号 / 样品名称 / 规格 / 产地 / 检验日期 / 判定结论）。
// 窄屏靠卡片自身横向滚动，不做换行 —— 六列的标签和值都短。

export function QualityBatchInfo({ detail }: { detail: QualityDetail }) {
  const badge = verdictBadge(detail.verdict)
  const cells: { label: string; value: string }[] = [
    { label: "委托编号", value: detail.entrustNo },
    { label: "样品名称", value: detail.sampleName },
    { label: "规格", value: detail.spec },
    { label: "产地", value: detail.origin },
    { label: "检验日期", value: detail.testDate },
  ]

  return (
    <Frame stacked spacing="sm" className="w-full">
      <FrameHeader>
        <div className="flex min-w-0 flex-col gap-0.5">
          <FrameTitle>批次信息</FrameTitle>
          <FrameDescription className="hidden truncate sm:block">
            这块委托的登记信息，来自检测记录快照。
          </FrameDescription>
        </div>
      </FrameHeader>

      <FramePanel className="p-0! shadow-none!">
        {/* 宽屏：一行六列的横表 */}
        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                {cells.map((cell) => (
                  <TableHead key={cell.label} className="whitespace-nowrap">
                    {cell.label}
                  </TableHead>
                ))}
                <TableHead className="text-center whitespace-nowrap">
                  判定结论
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                {cells.map((cell) => (
                  <TableCell
                    key={cell.label}
                    className="font-medium whitespace-nowrap tabular-nums"
                  >
                    {cell.value || "—"}
                  </TableCell>
                ))}
                <TableCell className="text-center">
                  <Badge variant={badge.variant}>{badge.label}</Badge>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        {/* 窄屏：六列横表在 390 上会被裁掉判定列，改成一列一行的竖表 */}
        <div className="md:hidden">
          {cells.map((cell) => (
            <div key={cell.label}>
              <EditableDetailRow
                label={cell.label}
                display={
                  <span className="flex min-h-8 min-w-0 items-center text-sm font-medium text-foreground">
                    <span className="min-w-0 truncate tabular-nums">
                      {cell.value || "—"}
                    </span>
                  </span>
                }
              />
              <Separator />
            </div>
          ))}
          <EditableDetailRow
            label="判定结论"
            display={
              <span className="flex min-h-8 items-center">
                <Badge variant={badge.variant}>{badge.label}</Badge>
              </span>
            }
          />
        </div>
      </FramePanel>
    </Frame>
  )
}
