"use client"

// 手机端质量批次卡：承接「正在检测 / 已判定 / 不合格」表在窄屏放不下的 6 列，
// 与库存 / 台账单据卡同款外壳（Card + 浅灰数据面板 + 直角令牌）。
// 数据源、口径、筛选、分页与桌面 DataGrid 完全共用，仅换手机端呈现。
import Link from "next/link"

import { verdictBadge } from "@/components/blocks/solution-agents-3/components/data"
import { Badge } from "@/components/reui/badge"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

import type { FinanceTableRow } from "./data"

export function MobileQualityBatchCards({
  rows,
  emptyMessage = "暂无数据",
}: {
  rows: FinanceTableRow[]
  emptyMessage?: string
}) {
  if (rows.length === 0) {
    return <div className="px-(--frame-panel-header-px) py-4 text-center text-sm text-muted-foreground">{emptyMessage}</div>
  }

  return (
    <div className="flex flex-col gap-3 px-(--frame-panel-header-px) py-3">
      {rows.map((row) => {
        const d = row.line.detail
        const entrust = d?.entrust ?? "—"
        const status = d?.status ?? "—"
        const badge = d?.status ? verdictBadge(d.status) : null
        const date = d?.date ?? "—"
        const origin = d?.origin ?? "—"
        const spec = d?.spec || "—"

        return (
          <Link
            key={row.id}
            href={`/analysis/quality/entrust/${encodeURIComponent(entrust)}`}
            prefetch={false}
            className="block rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
          >
            <Card size="sm" className="w-full transition-colors hover:bg-muted/30">
              <CardHeader>
                <CardTitle
                  className="min-w-0 line-clamp-2 whitespace-normal"
                  title={row.line.label}
                >
                  {row.line.label}
                </CardTitle>
                <CardDescription className="truncate tabular-nums">
                  {entrust} · {date}
                </CardDescription>
                <CardAction>
                  <Badge
                    variant={badge?.variant ?? "outline"}
                    className="shrink-0 font-medium"
                  >
                    {badge?.label ?? status}
                  </Badge>
                </CardAction>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">产地</div>
                    <div className="truncate text-sm font-medium tabular-nums text-foreground" title={origin}>
                      {origin}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">规格</div>
                    <div className="truncate text-sm font-medium tabular-nums text-foreground" title={spec}>
                      {spec}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        )
      })}
    </div>
  )
}
