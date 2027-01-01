import { ClipboardList } from "lucide-react"

import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Progress } from "@/components/reui/progress"
import type { SupplierCoverage } from "@/lib/supplier-data"

/**
 * 模块 2：资料待完善。
 *
 * 原来这里是一条审计语义的事件队列（带审核进度与经办人），供应商没有审核流程，
 * 整块换成真实缺口：140 家只有名称，
 * 以及资质/考察的真实覆盖进度。
 */
export function SupplierGapsPanel({ data }: { data: SupplierCoverage }) {
  const percent = (value: number) => (data.total ? (value / data.total) * 100 : 0)
  const rows = [
    { label: "有资质", value: data.certCoverage },
    { label: "有考察记录", value: data.visitCoverage },
  ]

  return (
    <Frame className="w-full">
      <FrameHeader className="flex-row items-center gap-2.5">
        <IconTile size="sm" aria-hidden="true">
          <ClipboardList />
        </IconTile>
        <div className="flex min-w-0 flex-col gap-px">
          <FrameTitle>资料待完善</FrameTitle>
          <FrameDescription className="text-xs">
            供应商共 {data.total} 家，其中 {data.nameOnly} 家只有名称
          </FrameDescription>
        </div>
      </FrameHeader>
      <FramePanel className="flex flex-col gap-3 px-4 py-4">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl leading-none font-semibold tracking-tight tabular-nums">
            {data.nameOnly}
          </span>
          <span className="text-sm text-foreground">家仅有名称</span>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">
          无分级 · 无联系人 · 无地址（几乎是同一批，不是四个独立问题）
        </p>
        <div className="mt-1 flex flex-col gap-3">
          {rows.map((row) => (
            <div key={row.label} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-muted-foreground">{row.label}</span>
                <span className="tabular-nums">
                  {row.value} / {data.total}
                </span>
              </div>
              <div className="bg-muted h-1 w-full overflow-hidden rounded-md">
                <Progress
                  value={percent(row.value)}
                  aria-label={row.label}
                  className="bg-info h-full rounded-md"
                />
              </div>
            </div>
          ))}
        </div>
      </FramePanel>
      <FrameFooter>
        {/* 同模块 1：包成单块文本，避免 flex 容器把文本节点拆成多项。 */}
        <p className="text-xs leading-5 text-muted-foreground">
          覆盖不是缺失，是真实进度：全量 {data.total} 家里，有资质{" "}
          {data.certCoverage} 家、有考察 {data.visitCoverage} 家。
        </p>
      </FrameFooter>
    </Frame>
  )
}
