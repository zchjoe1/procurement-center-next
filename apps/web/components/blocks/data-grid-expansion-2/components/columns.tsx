"use client"

import { Badge, type BadgeProps } from "@/components/reui/badge"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { type ColumnDef } from "@tanstack/react-table"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { ChevronRightIcon, CircleCheckIcon, InfoIcon, TrendingDown, TrendingUp, TriangleAlertIcon } from "lucide-react"

import {
  SUMMARY_KEY,
  formatFinanceCurrency,
  getFinanceDisplayValue,
  getFinanceVariancePercent,
  type FinanceTableRow,
  type FinanceView,
  type IFinanceLine,
  type IFinanceMonth,
} from "./data"

const financeTooltipClassName =
  "bg-foreground text-background min-w-[220px] border border-white/10 p-3.5 shadow-xl ring-1 ring-white/10"

function getPlanMatchSummary(score: number) {
  if (score >= 85) return "当前月份整体贴合计划。"
  if (score >= 60) return "当前月份出现一定偏差。"
  return "当前月份偏差较大。"
}

function FinanceTooltipMetricRow({
  label,
  value,
}: {
  label: string
  value: string
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-background/60">{label}</span>
      <span className="text-background/92 text-right font-medium tabular-nums">
        {value}
      </span>
    </div>
  )
}

function isDetailRow(
  row: FinanceTableRow
): row is Extract<FinanceTableRow, { kind: "detail" }> {
  return row.kind === "detail"
}

function canExpand(line: IFinanceLine) {
  return (line.children?.length ?? 0) > 0
}

function getPlanMatchScore(line: IFinanceLine, visibleMonthKeys: string[]) {
  const { planMagnitude, varianceMagnitude } = visibleMonthKeys.reduce(
    (sum, monthKey) => {
      const point = line.values[monthKey]
      if (!point) return sum

      return {
        planMagnitude: sum.planMagnitude + Math.abs(point.plan),
        varianceMagnitude:
          sum.varianceMagnitude + Math.abs(point.actual - point.plan),
      }
    },
    { planMagnitude: 0, varianceMagnitude: 0 }
  )

  if (planMagnitude === 0) return 100

  const rawScore = Math.max(
    0,
    Math.min(100, Math.round(100 - (varianceMagnitude / planMagnitude) * 100))
  )

  // Keep plan-match confidence believable for finance surfaces.
  if (rawScore <= 85) return rawScore

  return Math.min(89, Math.round(85 + (rawScore - 85) * 0.35))
}

function getVisibleFinanceTotals(
  line: IFinanceLine,
  visibleMonthKeys: string[]
) {
  return visibleMonthKeys.reduce(
    (sum, monthKey) => {
      const point = line.values[monthKey]
      if (!point) return sum

      return {
        actual: sum.actual + point.actual,
        plan: sum.plan + point.plan,
        variance: sum.variance + (point.actual - point.plan),
      }
    },
    { actual: 0, plan: 0, variance: 0 }
  )
}

function getMonthMeta(monthKey: string, months: IFinanceMonth[]) {
  return months.find((month) => month.key === monthKey)
}

function getFinanceDetailInsight(
  line: IFinanceLine,
  visibleMonthKeys: string[],
  months: IFinanceMonth[]
) {
  const dominantPoint = visibleMonthKeys.reduce<{
    monthKey: string
    percent: number
    absPercent: number
    actual: number
    plan: number
    variance: number
  } | null>((dominant, monthKey) => {
    const percent = getFinanceVariancePercent(line, monthKey)
    const point = line.values[monthKey]

    if (!point || percent == null) return dominant

    const candidate = {
      monthKey,
      percent,
      absPercent: Math.abs(percent),
      actual: point.actual,
      plan: point.plan,
      variance: point.actual - point.plan,
    }

    if (!dominant || candidate.absPercent > dominant.absPercent) {
      return candidate
    }

    return dominant
  }, null)

  if (!dominantPoint) {
    return {
      trendToneClassName: "text-muted-foreground",
      statusIconToneClassName: "text-muted-foreground",
      badgeVariant: "secondary" as BadgeProps["variant"],
      badgeLabel: "无基准",
      detail: "当前月份没有可对比的计划基准。",
      monthLabel: "当前区间",
      actualLabel: "实际: —",
      planLabel: "计划: —",
      varianceLabel: "差异: —",
      signedPercentLabel: "—",
      statusIcon: (
        <InfoIcon aria-hidden="true" />
      ),
    }
  }

  const month = getMonthMeta(dominantPoint.monthKey, months)
  const monthLabel = month?.label ?? dominantPoint.monthKey
  const roundedPercent = Math.round(dominantPoint.absPercent)
  const signedPercentLabel = `${dominantPoint.percent >= 0 ? "+" : "-"}${roundedPercent}%`
  const isSpendLine = dominantPoint.plan < 0
  const isFavorable = dominantPoint.variance > 0

  if (roundedPercent < 10) {
    return {
      trendToneClassName: "text-muted-foreground",
      statusIconToneClassName: "text-emerald-500",
      badgeVariant: "success" as BadgeProps["variant"],
      badgeLabel: "平稳",
      detail: `${monthLabel}与计划偏差在 ${roundedPercent}% 以内。`,
      monthLabel,
      actualLabel: `实际: ${formatFinanceCurrency(dominantPoint.actual)}`,
      planLabel: `计划: ${formatFinanceCurrency(dominantPoint.plan)}`,
      varianceLabel: `差异: ${formatFinanceCurrency(dominantPoint.variance)}`,
      signedPercentLabel,
      statusIcon: (
        <CircleCheckIcon aria-hidden="true" />
      ),
    }
  }

  if (isFavorable && isSpendLine && roundedPercent >= 40) {
    return {
      trendToneClassName: "text-warning",
      statusIconToneClassName: "text-warning",
      badgeVariant: "warning" as BadgeProps["variant"],
      badgeLabel: "节奏",
      detail: `${monthLabel}支出比计划低 ${roundedPercent}%，更像付款节奏后移，非持续节约。`,
      monthLabel,
      actualLabel: `实际: ${formatFinanceCurrency(dominantPoint.actual)}`,
      planLabel: `计划: ${formatFinanceCurrency(dominantPoint.plan)}`,
      varianceLabel: `差异: ${formatFinanceCurrency(dominantPoint.variance)}`,
      signedPercentLabel,
      statusIcon: (
        <InfoIcon aria-hidden="true" />
      ),
    }
  }

  if (isFavorable && !isSpendLine && roundedPercent >= 60) {
    return {
      trendToneClassName: "text-destructive",
      statusIconToneClassName: "text-destructive",
      badgeVariant: "destructive" as BadgeProps["variant"],
      badgeLabel: "突增",
      detail: `${monthLabel}比计划高 ${roundedPercent}%，更像一次性突增，非持续增长。`,
      monthLabel,
      actualLabel: `实际: ${formatFinanceCurrency(dominantPoint.actual)}`,
      planLabel: `计划: ${formatFinanceCurrency(dominantPoint.plan)}`,
      varianceLabel: `差异: ${formatFinanceCurrency(dominantPoint.variance)}`,
      signedPercentLabel,
      statusIcon: (
        <TriangleAlertIcon aria-hidden="true" />
      ),
    }
  }

  if (isFavorable) {
    return {
      trendToneClassName: "text-emerald-600",
      statusIconToneClassName: "text-emerald-500",
      badgeVariant: "success" as BadgeProps["variant"],
      badgeLabel: "有利",
      detail: isSpendLine
        ? `${monthLabel}支出比计划低 ${roundedPercent}%。`
        : `${monthLabel}比计划高 ${roundedPercent}%。`,
      monthLabel,
      actualLabel: `实际: ${formatFinanceCurrency(dominantPoint.actual)}`,
      planLabel: `计划: ${formatFinanceCurrency(dominantPoint.plan)}`,
      varianceLabel: `差异: ${formatFinanceCurrency(dominantPoint.variance)}`,
      signedPercentLabel,
      statusIcon: (
        <CircleCheckIcon aria-hidden="true" />
      ),
    }
  }

  const isCritical = isSpendLine ? roundedPercent >= 10 : roundedPercent >= 20

  const detail = isSpendLine
    ? `${monthLabel}支出超计划 ${roundedPercent}%。`
    : `${monthLabel}比计划低 ${roundedPercent}%。`

  if (isCritical) {
    return {
      trendToneClassName: "text-destructive",
      statusIconToneClassName: "text-destructive",
      badgeVariant: "destructive" as BadgeProps["variant"],
      badgeLabel: "严重",
      detail,
      monthLabel,
      actualLabel: `实际: ${formatFinanceCurrency(dominantPoint.actual)}`,
      planLabel: `计划: ${formatFinanceCurrency(dominantPoint.plan)}`,
      varianceLabel: `差异: ${formatFinanceCurrency(dominantPoint.variance)}`,
      signedPercentLabel,
      statusIcon: (
        <TriangleAlertIcon aria-hidden="true" />
      ),
    }
  }

  return {
    trendToneClassName: "text-warning",
    statusIconToneClassName: "text-warning",
    badgeVariant: "warning" as BadgeProps["variant"],
    badgeLabel: "关注",
    detail,
    monthLabel,
    actualLabel: `实际: ${formatFinanceCurrency(dominantPoint.actual)}`,
    planLabel: `计划: ${formatFinanceCurrency(dominantPoint.plan)}`,
    varianceLabel: `差异: ${formatFinanceCurrency(dominantPoint.variance)}`,
    signedPercentLabel,
    statusIcon: (
      <InfoIcon aria-hidden="true" />
    ),
  }
}

function planMatchToneClass(score: number) {
  if (score >= 85) return "text-emerald-500"
  if (score >= 60) return "text-amber-500"
  return "text-rose-500"
}

function planMatchBadgeVariant(score: number): BadgeProps["variant"] {
  if (score >= 85) return "success"
  if (score >= 60) return "warning"
  return "destructive"
}

function FinancePlanMatchIndicator({
  line,
  visibleMonthKeys,
}: {
  line: IFinanceLine
  visibleMonthKeys: string[]
}) {
  const score = getPlanMatchScore(line, visibleMonthKeys)
  const totals = getVisibleFinanceTotals(line, visibleMonthKeys)
  const radius = 8
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference - (score / 100) * circumference

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            className="hover:text-foreground focus-visible:ring-ring focus-visible:ring-offset-background inline-flex items-center gap-1.5 rounded-sm transition-colors focus-visible:ring-2 focus-visible:ring-offset-2"
            aria-label={`Plan match ${score}%. Actual ${formatFinanceCurrency(totals.actual)} versus plan ${formatFinanceCurrency(totals.plan)} in the visible range.`}
          />
        }
      >
        <svg
          viewBox="0 0 24 24"
          className={cn("size-5 shrink-0", planMatchToneClass(score))}
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="12"
            r={radius}
            fill="none"
            className="stroke-border"
            strokeWidth="3"
          />
          <circle
            cx="12"
            cy="12"
            r={radius}
            fill="none"
            className="stroke-current"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 12 12)"
          />
        </svg>
        <span className="text-muted-foreground text-xs tabular-nums">
          {score}%
        </span>
      </TooltipTrigger>
      {/* Content */}
      <TooltipContent
        side="top"
        className={cn("max-w-xs", financeTooltipClassName)}
      >
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <Badge variant={planMatchBadgeVariant(score)} size="sm">
              Plan Match
            </Badge>
            <span className="text-sm font-medium tabular-nums">{score}%</span>
          </div>
          <p className="text-background/88 text-sm leading-5">
            {getPlanMatchSummary(score)}
          </p>
          <div className="grid gap-1.5 border-t border-white/10 pt-2.5 text-[11px] leading-4">
            <FinanceTooltipMetricRow
              label="实际"
              value={formatFinanceCurrency(totals.actual)}
            />
            <FinanceTooltipMetricRow
              label="计划"
              value={formatFinanceCurrency(totals.plan)}
            />
            <FinanceTooltipMetricRow
              label="差异"
              value={formatFinanceCurrency(totals.variance)}
            />
          </div>
        </div>
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * 占比圆环：仅供汇总模式的首列，填充比例 = 该行构成占比（0-100）。
 * 占比是结构量不是好坏指标，统一用主色，不上红黄绿；复用模板原 SVG 结构。
 */
export function ShareRing({ share, label }: { share: number | null; label: string }) {
  const value = share ?? 0
  const radius = 8
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference - (Math.min(100, Math.max(0, value)) / 100) * circumference

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            className="hover:text-foreground focus-visible:ring-ring focus-visible:ring-offset-background inline-flex items-center gap-1.5 rounded-sm transition-colors focus-visible:ring-2 focus-visible:ring-offset-2"
            aria-label={`${label}占比 ${value.toFixed(1)}%`}
          />
        }
      >
        <svg viewBox="0 0 24 24" className="text-primary size-5 shrink-0" aria-hidden="true">
          <circle cx="12" cy="12" r={radius} fill="none" className="stroke-border" strokeWidth="3" />
          <circle
            cx="12"
            cy="12"
            r={radius}
            fill="none"
            className="stroke-current"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 12 12)"
          />
        </svg>
        <span className="text-muted-foreground text-xs tabular-nums">
          {value.toFixed(1)}%
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className={cn("max-w-xs", financeTooltipClassName)}>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{label}</span>
          <span className="text-sm font-medium tabular-nums">{value.toFixed(1)}%</span>
        </div>
      </TooltipContent>
    </Tooltip>
  )
}

function FinanceProgressIndicator({
  line,
  visibleMonthKeys,
}: {
  line: IFinanceLine
  visibleMonthKeys: string[]
}) {
  return (
    <div className="ml-auto flex shrink-0 items-center justify-end">
      <FinancePlanMatchIndicator
        line={line}
        visibleMonthKeys={visibleMonthKeys}
      />
    </div>
  )
}

function FinanceDetailAlertIndicator({
  line,
  visibleMonthKeys,
  months,
}: {
  line: IFinanceLine
  visibleMonthKeys: string[]
  months: IFinanceMonth[]
}) {
  const insight = getFinanceDetailInsight(line, visibleMonthKeys, months)

  return (
    <div className="ml-auto flex shrink-0 justify-end">
      {/* Actions */}
      <div className="inline-flex items-center justify-end gap-2">
        <span
          className={cn(
            "text-xs font-medium tabular-nums",
            insight.trendToneClassName
          )}
        >
          {insight.signedPercentLabel}
        </span>
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                className={cn(
                  "hover:text-foreground focus-visible:ring-ring focus-visible:ring-offset-background inline-flex items-center justify-center rounded-sm transition-colors focus-visible:ring-2 focus-visible:ring-offset-2",
                  insight.statusIconToneClassName
                )}
                aria-label={`${insight.badgeLabel}. ${insight.detail}`}
              />
            }
          >
            {insight.statusIcon}
          </TooltipTrigger>
          <TooltipContent
            side="top"
            className={cn("max-w-xs", financeTooltipClassName)}
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <Badge variant={insight.badgeVariant} size="sm">
                  {insight.badgeLabel}
                </Badge>
                <span className="text-sm font-medium">
                  {insight.monthLabel}
                </span>
              </div>
              <p className="text-background/88 text-sm leading-5">
                {insight.detail}
              </p>
              <div className="grid gap-1.5 border-t border-white/10 pt-2.5 text-[11px] leading-4">
                <FinanceTooltipMetricRow
                  label="实际"
                  value={insight.actualLabel.replace("实际: ", "")}
                />
                <FinanceTooltipMetricRow
                  label="计划"
                  value={insight.planLabel.replace("计划: ", "")}
                />
                <FinanceTooltipMetricRow
                  label="差异"
                  value={insight.varianceLabel.replace("差异: ", "")}
                />
              </div>
            </div>
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

function ExpandSlot({
  line,
  expanded,
  onToggle,
}: {
  line: IFinanceLine
  expanded: boolean
  onToggle: () => void
}) {
  if (!canExpand(line)) {
    return <div className="size-6 shrink-0" aria-hidden="true" />
  }

  return (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      className="text-muted-foreground hover:text-foreground size-6 shrink-0 rounded-md p-0 shadow-none"
      aria-label={`${expanded ? "收起" : "展开"}${line.label}的明细`}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onToggle()
      }}
    >
      <ChevronRightIcon aria-hidden="true" />
    </Button>
  )
}

function FinanceLabelCell({
  row,
  expanded,
  onToggleExpand,
  visibleMonthKeys,
  months,
}: {
  row: FinanceTableRow
  expanded: boolean
  onToggleExpand: () => void
  visibleMonthKeys: string[]
  months: IFinanceMonth[]
}) {
  if (isDetailRow(row)) {
    return (
      <div className="flex w-full min-w-0 items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="size-6 shrink-0" aria-hidden="true" />
          <span className="text-muted-foreground block min-w-0 truncate pl-4 text-sm">
            {row.line.label}
          </span>
        </div>
        <FinanceDetailAlertIndicator
          line={row.line}
          visibleMonthKeys={visibleMonthKeys}
          months={months}
        />
      </div>
    )
  }

  return (
    <div className="flex w-full min-w-0 items-center gap-3">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <ExpandSlot
          line={row.line}
          expanded={expanded}
          onToggle={onToggleExpand}
        />
        <span className="text-foreground block min-w-0 truncate text-sm font-semibold">
          {row.line.label}
        </span>
      </div>
      <FinanceProgressIndicator
        line={row.line}
        visibleMonthKeys={visibleMonthKeys}
      />
    </div>
  )
}

function VarianceCell({
  line,
  monthKey,
  detail = false,
}: {
  line: IFinanceLine
  monthKey: string
  detail?: boolean
}) {
  const value = getFinanceDisplayValue(line, monthKey, "variance")
  const percent = getFinanceVariancePercent(line, monthKey)
  const toneClassName =
    value > 0
      ? "text-emerald-600"
      : value < 0
        ? "text-rose-600"
        : "text-muted-foreground"

  return (
    <div className="flex w-full items-center justify-end gap-2">
      <span
        className={cn(
          "text-foreground text-sm tabular-nums",
          !detail && "font-medium"
        )}
      >
        {formatFinanceCurrency(value)}
      </span>
      {percent != null ? (
        <span
          className={cn(
            "inline-flex items-center gap-1 text-xs tabular-nums",
            toneClassName
          )}
        >
          {value >= 0 ? (
            <TrendingUp className="size-3" aria-hidden="true" />
          ) : (
            <TrendingDown className="size-3" aria-hidden="true" />
          )}
          {Math.abs(percent).toFixed(0)}%
        </span>
      ) : null}
    </div>
  )
}

function FinanceValueCell({
  row,
  monthKey,
  view,
}: {
  row: FinanceTableRow
  monthKey: string
  view: FinanceView
}) {
  if (view === "variance") {
    return (
      <VarianceCell
        line={row.line}
        monthKey={monthKey}
        detail={isDetailRow(row)}
      />
    )
  }

  const value = getFinanceDisplayValue(row.line, monthKey, view)

  return (
    <div className="flex w-full justify-end">
      <span
        className={cn(
          "text-foreground text-sm tabular-nums",
          !isDetailRow(row) && "font-medium"
        )}
      >
        {formatFinanceCurrency(value)}
      </span>
    </div>
  )
}

/**
 * 采购方式构成（summaryMode=true）：采购方式 | 采购金额 | 占比 | 上年同期 | 同比。
 * 这是 dfb2668（年度计划模块）之前的实现；当时把返回列整段换成计划表字段，
 * 导致本页被计划表覆盖。2026-12-22 恢复原五列，计划表另走 createPlanColumns。
 */
export function createSummaryColumns({
  view = "actuals",
  isExpanded,
  onToggleExpanded,
  showShareRing = true,
}: {
  /** 三个页签只高亮对应列：本期→金额、上期→上年同期、差异→同比。字段始终五列。 */
  view?: FinanceView
  isExpanded: (lineId: string) => boolean
  onToggleExpanded: (lineId: string) => void
  showShareRing?: boolean
}): ColumnDef<DataGridFeatures, FinanceTableRow>[] {
  const shareCell = (row: FinanceTableRow) => {
    if (row.line.share == null) return "—"
    return `${row.line.share.toFixed(1)}%`
  }
  const pointOf = (row: FinanceTableRow) => row.line.values[SUMMARY_KEY]
  const yoyCell = (row: FinanceTableRow) => {
    const point = pointOf(row)
    if (!point || !point.plan) return "—"
    const pct = ((point.actual - point.plan) / Math.abs(point.plan)) * 100
    return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`
  }

  const rightCell = (
    render: (row: FinanceTableRow) => string,
    color?: (row: FinanceTableRow) => string | undefined,
    cellTitle?: (row: FinanceTableRow) => string | undefined
  ) => ({
    cell: ({ row }: { row: { original: FinanceTableRow } }) => (
      <div className="flex w-full justify-end">
        <span
          title={cellTitle?.(row.original)}
          className={cn(
            "text-sm tabular-nums",
            color?.(row.original) ?? "text-foreground",
            !isDetailRow(row.original) && "font-medium"
          )}
        >
          {render(row.original)}
        </span>
      </div>
    ),
    size: 112,
    enableSorting: false,
    meta: { headerClassName: "text-right!", cellClassName: "text-right!" },
  })

  const lineColumn: ColumnDef<DataGridFeatures, FinanceTableRow> = {
    accessorFn: (row) => row.line.label,
    id: "line",
    header: ({ column }) => (
      <DataGridColumnHeader title="采购方式 / 品类" column={column} />
    ),
    cell: ({ row }) => (
      <div className="flex w-full min-w-0 items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {isDetailRow(row.original) ? (
            <div className="size-6 shrink-0" aria-hidden="true" />
          ) : (
            <ExpandSlot
              line={row.original.line}
              expanded={isExpanded(row.original.line.id)}
              onToggle={() => onToggleExpanded(row.original.line.id)}
            />
          )}
          <span
            className={cn(
              "text-foreground block min-w-0 truncate text-sm",
              !isDetailRow(row.original) && "font-semibold"
            )}
          >
            {row.original.line.label}
          </span>
          {showShareRing ? (
            <ShareRing share={row.original.line.share ?? null} label={row.original.line.label} />
          ) : null}
        </div>
      </div>
    ),
    enableSorting: false,
    enableHiding: false,
    size: 240,
    minSize: 220,
    maxSize: 280,
    meta: {
      // 让首列吸收整行剩余宽度，把四个数值列推到卡片右侧，避免右边空一大片。
      fillWidth: true,
      headerClassName: "sticky left-0 z-10 bg-card",
      cellClassName: "sticky left-0 z-10 bg-card",
    },
  }

  const actualColumn: ColumnDef<DataGridFeatures, FinanceTableRow> = {
    id: "actual",
    header: ({ column }) => (
      <DataGridColumnHeader
        title="采购金额"
        column={column}
        className="w-full justify-end text-right"
      />
    ),
    accessorFn: (row) => pointOf(row)?.actual ?? 0,
    ...rightCell((row) => formatFinanceCurrency(pointOf(row)?.actual ?? 0)),
  }

  const shareColumn: ColumnDef<DataGridFeatures, FinanceTableRow> = {
    id: "share",
    header: ({ column }) => (
      <DataGridColumnHeader
        title="占比"
        column={column}
        className="w-full justify-end text-right"
        icon={
          <Tooltip>
            <TooltipTrigger
              render={
                <span
                  className="inline-flex items-center text-muted-foreground"
                  aria-label="占比口径说明"
                >
                  <InfoIcon className="size-3.5" />
                </span>
              }
            />
            <TooltipContent>
              父行为占全表采购金额的比例；展开子行为占所属采购方式金额的比例（方式内占比）
            </TooltipContent>
          </Tooltip>
        }
      />
    ),
    accessorFn: (row) => row.line.share ?? 0,
    ...rightCell(shareCell, undefined, (row) =>
      isDetailRow(row)
        ? "占所属采购方式金额的比例（方式内占比）"
        : "占全表采购金额的比例"
    ),
  }

  const planColumn: ColumnDef<DataGridFeatures, FinanceTableRow> = {
    id: "plan",
    header: ({ column }) => (
      <DataGridColumnHeader
        title="上年同期"
        column={column}
        className="w-full justify-end text-right"
      />
    ),
    accessorFn: (row) => pointOf(row)?.plan ?? 0,
    ...rightCell((row) => {
      const point = pointOf(row)
      return point && point.plan ? formatFinanceCurrency(point.plan) : "—"
    }),
  }

  const yoyColumn: ColumnDef<DataGridFeatures, FinanceTableRow> = {
    id: "yoy",
    header: ({ column }) => (
      <DataGridColumnHeader
        title="同比"
        column={column}
        className="w-full justify-end text-right"
      />
    ),
    accessorFn: (row) => yoyCell(row),
    ...rightCell(yoyCell, (row) => {
      const point = pointOf(row)
      if (!point || !point.plan) return "text-muted-foreground"
      return point.actual >= point.plan ? "text-emerald-600" : "text-rose-600"
    }),
  }

  // 页签只换高亮，不拆字段：五列始终在屏上，避免点一下就少两个指标。
  const focusId = view === "plan" ? "plan" : view === "variance" ? "yoy" : "actual"
  const focus = (column: ColumnDef<DataGridFeatures, FinanceTableRow>) => {
    if (column.id !== focusId) return column
    const meta = column.meta as
      | { headerClassName?: string; cellClassName?: string }
      | undefined
    return {
      ...column,
      meta: {
        ...meta,
        headerClassName: `${meta?.headerClassName ?? ""} bg-muted/70 font-semibold`,
        cellClassName: `${meta?.cellClassName ?? ""} bg-muted/25`,
      },
    }
  }
  return [
    lineColumn,
    focus(actualColumn),
    shareColumn,
    focus(planColumn),
    focus(yoyColumn),
  ]
}

/** 年度计划明细专用：planFields 驱动的单位/数量/金额/季度列，父行=类别、子行=物料。 */
export function createPlanColumns({
  isExpanded,
  onToggleExpanded,
}: {
  isExpanded: (lineId: string) => boolean
  onToggleExpanded: (lineId: string) => void
}): ColumnDef<DataGridFeatures, FinanceTableRow>[] {
  const fieldsOf = (row: FinanceTableRow) => row.line.planFields
  const numText = (value: number | null | undefined, digits = 0) =>
    value == null ? "—" : value.toLocaleString("zh-CN", { maximumFractionDigits: digits })
  const rightCell = (render: (row: FinanceTableRow) => string) => ({
    cell: ({ row }: { row: { original: FinanceTableRow } }) => (
      <div className="flex w-full justify-end">
        <span className="text-foreground text-sm tabular-nums">{render(row.original)}</span>
      </div>
    ),
    size: 112,
    enableSorting: false,
    meta: { headerClassName: "text-right!", cellClassName: "text-right!" },
  })
  const planNumberColumn = (
    id: string,
    title: string,
    key: "price" | "need" | "reserve" | "total" | "stock" | "qty" | "amount" | "q1" | "q2" | "q3" | "q4" | "q1Amount" | "q2Amount" | "q3Amount" | "q4Amount",
    digits = 0
  ): ColumnDef<DataGridFeatures, FinanceTableRow> => ({
    id,
    header: ({ column }) => (
      <DataGridColumnHeader title={title} column={column} className="w-full justify-end text-right" />
    ),
    accessorFn: (row) => fieldsOf(row)?.[key] ?? 0,
    ...rightCell((row) => {
      const value = fieldsOf(row)?.[key]
      if (value == null || (key === "price" && isDetailRow(row) === false)) return "—"
      return key === "amount" || key.endsWith("Amount") ? numText(value / 1e4, 1) : numText(value, digits)
    }),
  })
  const unitColumn: ColumnDef<DataGridFeatures, FinanceTableRow> = {
    id: "unit",
    header: ({ column }) => <DataGridColumnHeader title="单位" column={column} />,
    accessorFn: (row) => fieldsOf(row)?.unit ?? "",
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm">{fieldsOf(row.original)?.unit ?? "—"}</span>
    ),
    size: 64,
    minSize: 56,
    enableSorting: false,
  }
  return [
    {
      accessorFn: (row) => row.line.label,
      id: "line",
      header: ({ column }) => <DataGridColumnHeader title="类别 / 物料" column={column} />,
      cell: ({ row }) => (
        <div className="flex w-full min-w-0 items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {isDetailRow(row.original) ? (
              <div className="size-6 shrink-0" aria-hidden="true" />
            ) : (
              <ExpandSlot
                line={row.original.line}
                expanded={isExpanded(row.original.line.id)}
                onToggle={() => onToggleExpanded(row.original.line.id)}
              />
            )}
            <span className="text-foreground block min-w-0 truncate text-sm">{row.original.line.label}</span>
          </div>
        </div>
      ),
      enableSorting: false,
      enableHiding: false,
      size: 240,
      minSize: 220,
      maxSize: 280,
      meta: {
        fillWidth: true,
        headerClassName: "sticky left-0 z-10 bg-card",
        cellClassName: "sticky left-0 z-10 bg-card",
      },
    },
    unitColumn,
    planNumberColumn("price", "计划价格", "price", 0),
    planNumberColumn("need", "需要数量", "need", 0),
    planNumberColumn("reserve", "合理储备", "reserve", 0),
    planNumberColumn("total", "合计", "total", 0),
    planNumberColumn("stock", "期末库存", "stock", 0),
    planNumberColumn("qty", "采购数量", "qty", 0),
    planNumberColumn("amount", "采购金额", "amount", 1),
    planNumberColumn("q1", "Q1数量", "q1", 0),
    planNumberColumn("q1Amount", "Q1金额", "q1Amount", 1),
    planNumberColumn("q2", "Q2数量", "q2", 0),
    planNumberColumn("q2Amount", "Q2金额", "q2Amount", 1),
    planNumberColumn("q3", "Q3数量", "q3", 0),
    planNumberColumn("q3Amount", "Q3金额", "q3Amount", 1),
    planNumberColumn("q4", "Q4数量", "q4", 0),
    planNumberColumn("q4Amount", "Q4金额", "q4Amount", 1),
  ]
}

export function createTreasuryColumns({
  view,
  visibleMonthKeys,
  months,
  isExpanded,
  onToggleExpanded,
}: {
  view: FinanceView
  visibleMonthKeys: string[]
  months: IFinanceMonth[]
  isExpanded: (lineId: string) => boolean
  onToggleExpanded: (lineId: string) => void
}): ColumnDef<DataGridFeatures, FinanceTableRow>[] {
  const visibleMonths = months.filter((month) =>
    visibleMonthKeys.includes(month.key)
  )

  const monthColumns: ColumnDef<DataGridFeatures, FinanceTableRow>[] =
    visibleMonths.map((month, index) => {
      const isLatestVisibleMonth = index === visibleMonths.length - 1

      return {
        accessorFn: (row) => getFinanceDisplayValue(row.line, month.key, view),
        id: month.key,
        header: ({ column }) => (
          <DataGridColumnHeader
            title={month.label}
            column={column}
            className="w-full justify-end text-right"
          />
        ),
        cell: ({ row }) => (
          <FinanceValueCell
            row={row.original}
            monthKey={month.key}
            view={view}
          />
        ),
        size: 160,
        enableSorting: false,
        meta: {
          headerClassName: cn(
            "text-right!",
            isLatestVisibleMonth && "bg-muted/35 pr-(--frame-panel-px)"
          ),
          cellClassName: cn(
            "text-right!",
            isLatestVisibleMonth && "bg-muted/20 pr-(--frame-panel-px)"
          ),
        },
      }
    })

  return [
    {
      accessorFn: (row) => row.line.label,
      id: "line",
      header: ({ column }) => (
        <DataGridColumnHeader title="采购方式 / 品类" column={column} />
      ),
      cell: ({ row }) => (
        <FinanceLabelCell
          row={row.original}
          visibleMonthKeys={visibleMonthKeys}
          months={months}
          expanded={
            isDetailRow(row.original) ? false : isExpanded(row.original.line.id)
          }
          onToggleExpand={() => {
            if (!isDetailRow(row.original)) {
              onToggleExpanded(row.original.line.id)
            }
          }}
        />
      ),
      enableSorting: false,
      enableHiding: false,
      minSize: 200,
      meta: {
        autoSize: true,
      },
    },
    ...monthColumns,
  ]
}
