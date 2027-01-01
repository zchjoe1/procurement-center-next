"use client"

// 手机端「计划明细」卡片：19 列桌面表格在 <640 下只能看见前两列，
// 这里沿用 MobileMethodCards 同款 Card + 浅灰数据面板，突出采购数量/金额与季度分布。
import { ChevronRightIcon } from "lucide-react"

import { cn } from "cn"

import { Card, CardContent } from "@/components/ui/card"

import { type IFinanceLine } from "./data"

const numText = (value: number | null | undefined, digits = 0) =>
  value == null ? "—" : value.toLocaleString("zh-CN", { maximumFractionDigits: digits })
const amountText = (value: number | null | undefined) =>
  value == null ? "—" : `${numText(value / 1e4, 1)} 万`

function Metric({
  label,
  value,
  muted,
}: {
  label: string
  value: string
  muted?: boolean
}) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div
        className={cn(
          "truncate text-sm font-medium tabular-nums",
          muted ? "text-muted-foreground" : "text-foreground"
        )}
      >
        {value}
      </div>
    </div>
  )
}

function PlanCard({
  line,
  expanded,
  onToggle,
}: {
  line: IFinanceLine
  expanded: boolean
  onToggle?: () => void
}) {
  const f = line.planFields
  const unit = f?.unit && f.unit !== "—" ? f.unit : ""
  const qty = f?.qty == null ? "—" : `${numText(f.qty)}${unit}`
  const quarters = [
    { label: "Q1", value: f?.q1Amount },
    { label: "Q2", value: f?.q2Amount },
    { label: "Q3", value: f?.q3Amount },
    { label: "Q4", value: f?.q4Amount },
  ]

  return (
    <Card size="sm" className="w-full">
      <div className="flex min-w-0 items-center gap-2 px-3">
        <button
          type="button"
          onClick={onToggle}
          aria-label={`${expanded ? "收起" : "展开"}${line.label}的明细`}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30 outline-none"
        >
          <ChevronRightIcon
            className={cn("size-4 transition-transform", expanded && "rotate-90")}
            aria-hidden="true"
          />
        </button>
        <span
          className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground"
          title={line.label}
        >
          {line.label}
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
          {amountText(f?.amount)}
        </span>
      </div>
      <CardContent className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 px-3 py-2.5">
          <Metric label="采购数量" value={qty} />
          <Metric label="采购金额（万元）" value={numText(f?.amount == null ? null : f.amount / 1e4, 1)} />
        </div>
        <div className="grid grid-cols-3 gap-x-2 gap-y-1 text-xs">
          <span className="text-muted-foreground">
            计划价格 <span className="tabular-nums text-foreground">{numText(f?.price)}</span>
          </span>
          <span className="text-muted-foreground">
            需要数量 <span className="tabular-nums text-foreground">{numText(f?.need)}</span>
          </span>
          <span className="text-muted-foreground">
            期末库存 <span className="tabular-nums text-foreground">{numText(f?.stock)}</span>
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5 border-t border-border pt-2 text-xs">
          {quarters.map((q) => (
            <div key={q.label} className="min-w-0">
              <div className="text-muted-foreground">{q.label}（万）</div>
              <div className="truncate tabular-nums text-foreground">
                {numText(q.value == null ? null : q.value / 1e4, 1)}
              </div>
            </div>
          ))}
        </div>
        {/* 与 MobileMethodCards 同款节奏：子行在父卡内用发丝线相连，不另起独立卡片 */}
        {expanded && (line.children?.length ?? 0) > 0 ? (
          <div className="border-t border-border divide-y divide-border">
            {(line.children ?? []).map((child) => {
              const cf = child.planFields
              return (
                <div
                  key={child.id}
                  className="flex items-center justify-between gap-2 py-2 text-xs"
                >
                  <span
                    className="min-w-0 truncate text-muted-foreground"
                    title={child.label}
                  >
                    {child.label}
                  </span>
                  <span className="shrink-0 tabular-nums text-foreground">
                    {amountText(cf?.amount)}
                    {cf?.qty != null ? (
                      <span className="ms-1.5 text-muted-foreground">
                        {numText(cf.qty)}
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
}

export function MobilePlanCards({
  lines,
  expandedIds,
  onToggle,
  search,
  rootMatches,
}: {
  lines: IFinanceLine[]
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
        const expanded = Boolean(
          expandedIds[line.id] || (search && rootMatches.has(line.id))
        )
        return (
          <PlanCard
            key={line.id}
            line={line}
            expanded={expanded}
            onToggle={() => onToggle(line.id)}
          />
        )
      })}
    </div>
  )
}
