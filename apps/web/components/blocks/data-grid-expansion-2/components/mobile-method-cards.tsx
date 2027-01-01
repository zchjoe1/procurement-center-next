"use client"

// 手机端「采购方式构成」卡片：承接 <640 下五列表格放不下的采购金额/占比/上年同期/同比，
// 与库存 / 台账 / 质量批次卡同款外壳（Card + 浅灰数据面板 + 直角令牌）。
// 数值与同比色带直接复用桌面列同一套函数，口径零分歧；展开箭头保留品类子行。
import { ChevronRightIcon } from "lucide-react"

import { cn } from "cn"

import { Card, CardContent } from "@/components/ui/card"

import { ShareRing } from "./columns"
import { formatFinanceCurrency, SUMMARY_KEY, type IFinanceLine } from "./data"

export function MobileMethodCards({
  lines,
  showShareRing,
  expandedIds,
  onToggle,
  search,
  rootMatches,
}: {
  lines: IFinanceLine[]
  showShareRing: boolean
  expandedIds: Record<string, boolean>
  onToggle: (lineId: string) => void
  search: string
  rootMatches: Map<string, boolean>
}) {
  if (lines.length === 0) {
    return <div className="py-4 text-center text-sm text-muted-foreground">暂无数据</div>
  }

  return (
    <div className="flex flex-col gap-3 py-3">
      {lines.map((line) => {
        const point = line.values[SUMMARY_KEY]
        const hasChildren = (line.children?.length ?? 0) > 0
        const expanded = Boolean(
          expandedIds[line.id] || (search && rootMatches.has(line.id))
        )
        const pct =
          point && point.plan
            ? ((point.actual - point.plan) / Math.abs(point.plan)) * 100
            : null
        const yoyText =
          pct == null ? "—" : `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`
        const yoyTone =
          pct == null
            ? "text-muted-foreground"
            : point.actual >= point.plan
              ? "text-emerald-600"
              : "text-rose-600"

        return (
          <Card key={line.id} size="sm" className="w-full">
            <div className="flex min-w-0 items-center gap-2 px-3">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => onToggle(line.id)}
                  aria-label={`${expanded ? "收起" : "展开"}${line.label}的明细`}
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30 outline-none"
                >
                  <ChevronRightIcon
                    className={cn("size-4 transition-transform", expanded && "rotate-90")}
                    aria-hidden="true"
                  />
                </button>
              ) : (
                <span className="size-6 shrink-0" aria-hidden="true" />
              )}
              <span
                className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground"
                title={line.label}
              >
                {line.label}
              </span>
              {showShareRing ? (
                <ShareRing share={line.share ?? null} label={line.label} />
              ) : null}
            </div>
            <CardContent className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">采购金额</div>
                  <div className="truncate text-sm font-medium tabular-nums text-foreground">
                    {formatFinanceCurrency(point?.actual ?? 0)}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">上年同期</div>
                  <div className="truncate text-sm font-medium tabular-nums text-foreground">
                    {point?.plan ? formatFinanceCurrency(point.plan) : "—"}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">同比</span>
                <span className={cn("font-medium tabular-nums", yoyTone)}>
                  {yoyText}
                </span>
              </div>
              {expanded && hasChildren ? (
                <div className="border-t border-border divide-y divide-border">
                  {(line.children ?? []).map((child) => {
                    const cp = child.values[SUMMARY_KEY]
                    return (
                      <div
                        key={child.id}
                        className="flex items-center justify-between gap-2 py-2 text-xs"
                      >
                        <span className="min-w-0 truncate text-muted-foreground" title={child.label}>
                          {child.label}
                        </span>
                        <span className="shrink-0 tabular-nums text-foreground">
                          {formatFinanceCurrency(cp?.actual ?? 0)}
                          {child.share != null ? (
                            <span
                              className="ms-1.5 text-muted-foreground"
                              title="占所属采购方式金额的比例（方式内占比）"
                            >
                              {child.share.toFixed(1)}%
                            </span>
                          ) : null}
                        </span>
                      </div>
                    )
                  })}
                </div>
              ) : null}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
