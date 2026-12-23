"use client"

// 窄屏库存行视图：每个物料一张 ReUI Card，沿用库存页已有的搜索/筛选状态。
// 桌面仍由调用方渲染 DataGrid，这里只替换手机端那一段表格区。
import { type ReactNode } from "react"
import { cn } from "cn"

import { Badge, type BadgeProps } from "@/components/reui/badge"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

import type { InvFields } from "./inventory-lines-stub"

type InventoryLineLike = {
  id: string
  name: string
  inv?: InvFields
}

const STATUS: Record<
  InvFields["status"],
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  out: { label: "缺货", variant: "destructive-light" },
  low: { label: "低于安全", variant: "destructive-light" },
  warn: { label: "接近安全", variant: "warning-light" },
  watch: { label: "偏低关注", variant: "info-light" },
  ok: { label: "充足", variant: "success-light" },
  na: { label: "未设安全", variant: "default" },
}

const NUM = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 })
const tons = (value: number) => `${NUM.format(value)} 吨`
// 与桌面库存表同口径：真 0 及舍成 0 的极小值统一弱化「—」，不让满屏 0 抢视线。
const shownZero = (value: number) => tons(value) === "0 吨"
const valueText = (value: number) => (shownZero(value) ? "—" : tons(value))

const valueColor = (status: InvFields["status"]) =>
  status === "out"
    ? "text-destructive"
    : status === "low"
      ? "text-destructive"
      : status === "warn"
        ? "text-warning-foreground"
      : "text-foreground"

// chart-39 的阶段条：按现存/安全百分比点亮，四舍五入、封顶 100%。
const SEGMENTS = 10

/** The line's name is its own field; inventory rows carry the rest under `inv`. */
function asInventoryLine(line: InventoryLineLike) {
  return {
    id: line.id,
    name: line.name,
    spec: line.inv?.spec || "",
    category: line.inv?.category || "—",
    code: line.inv?.code || "—",
    qty: line.inv?.qty ?? 0,
    safety: line.inv?.safety ?? 0,
    gap: Math.max(0, line.inv?.gap ?? 0),
    status: line.inv?.status ?? "na",
  }
}

export function MobileInventoryCards({
  lines,
  emptyMessage,
}: {
  lines: InventoryLineLike[]
  emptyMessage?: ReactNode
}) {
  if (lines.length === 0) {
    return <div className="px-(--frame-panel-header-px) py-4">{emptyMessage}</div>
  }

  return (
    <div className="flex flex-col gap-3 px-(--frame-panel-header-px) py-3">
      {lines.map((line) => {
        const item = asInventoryLine(line)
        const status = STATUS[item.status]
        const pct =
          item.safety > 0
            ? Math.min(100, Math.round((item.qty / item.safety) * 100))
            : 0
        const lit = Math.min(SEGMENTS, Math.round((pct / 100) * SEGMENTS))

        // 无 spec 的原材料不拼空「· —」，副标题只列有值的字段。
        const subtitle = [item.category, item.code, item.spec]
          .filter(Boolean)
          .join(" · ")

        return (
          <Card key={item.id} size="sm" className="w-full">
            <CardHeader>
              <CardTitle
                className="min-w-0 line-clamp-2 whitespace-normal sm:truncate"
                title={item.name}
              >
                {item.name}
              </CardTitle>
              <CardDescription className="truncate">
                {subtitle}
              </CardDescription>
              <CardAction>
                <Badge variant={status.variant} className="shrink-0">
                  {status.label}
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {/* 与供应商卡片同款的浅灰数据面板，承托三个库存数值。 */}
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">现存量</div>
                  <div
                    className={cn(
                      "font-medium tabular-nums",
                      shownZero(item.qty)
                        ? "text-muted-foreground"
                        : valueColor(item.status)
                    )}
                  >
                    {valueText(item.qty)}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">安全库存</div>
                  <div
                    className={cn(
                      "font-medium tabular-nums",
                      shownZero(item.safety) && "text-muted-foreground"
                    )}
                  >
                    {valueText(item.safety)}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">缺口</div>
                  <div
                    className={cn(
                      "font-medium tabular-nums",
                      shownZero(item.gap)
                        ? "text-muted-foreground"
                        : "text-destructive"
                    )}
                  >
                    {valueText(item.gap)}
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <div
                  role="img"
                  aria-label={`现存占安全库存 ${pct}%，${lit} / ${SEGMENTS} 段`}
                  className="flex h-1.5 items-center gap-1"
                >
                  {Array.from({ length: SEGMENTS }, (_, index) => (
                    <span
                      key={index}
                      aria-hidden="true"
                      className={cn(
                        "h-full flex-1 rounded-full",
                        index < lit ? "bg-success" : "bg-muted"
                      )}
                    />
                  ))}
                </div>
                <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
                  <span>现存 / 安全</span>
                  <span>{shownZero(item.safety) ? "—" : `${pct}%`}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
