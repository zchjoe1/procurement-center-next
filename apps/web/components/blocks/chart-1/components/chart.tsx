"use client"

import { useState, type ComponentProps, type ReactNode } from "react"
import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FramePanel,
} from "@/components/reui/frame"
import { cn } from "cn"
import { Line, LineChart, XAxis } from "recharts"

import { Button } from "@/components/ui/button"
import { ChartContainer, ChartTooltip } from "@/components/ui/chart"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

import {
  chartConfig,
  inventoryMetrics,
  inventorySummaries,
  PERIODS,
  type InventoryMetric,
  type MetricTone,
  type PeriodKey,
} from "./data"
import { DotField } from "./dot-field"
import { ArrowRightIcon, HelpCircleIcon } from "lucide-react"

// Each delta renders as a tone-colored chip so health reads at a glance.
const toneBadgeVariant: Record<
  MetricTone,
  ComponentProps<typeof Badge>["variant"]
> = {
  positive: "success-light",
  negative: "destructive-light",
  warning: "warning-light",
  neutral: "secondary",
}

const MiniTrendTooltip = ({
  active,
  payload,
  metric,
}: {
  active?: boolean
  payload?: {
    value: number
    payload: { marker: string; value: number }
  }[]
  metric: InventoryMetric
}) => {
  if (active && payload && payload.length) {
    const point = payload[0].payload

    return (
      <div className="bg-popover min-w-28 rounded-lg border p-2.5 shadow-sm">
        <div className="text-muted-foreground mb-1 text-[10px] font-medium tracking-wide uppercase">
          {metric.label} / {point.marker}
        </div>
        <div className="text-popover-foreground text-sm font-semibold tabular-nums">
          {point.value.toLocaleString()} {metric.unit}
        </div>
      </div>
    )
  }

  return null
}

function MiniTrendChart({ metric }: { metric: InventoryMetric }) {
  return (
    <ChartContainer
      config={chartConfig}
      initialDimension={{ width: 104, height: 48 }}
      className="aspect-auto h-12 w-24 shrink-0"
      aria-label={`${metric.label} trend`}
    >
      <LineChart
        data={metric.chartData}
        margin={{ top: 6, right: 2, bottom: 6, left: 2 }}
      >
        <XAxis dataKey="marker" hide />
        <ChartTooltip
          content={<MiniTrendTooltip metric={metric} />}
          allowEscapeViewBox={{ x: true, y: true }}
          wrapperStyle={{ zIndex: 50 }}
        />
        <Line
          type="natural"
          dataKey="value"
          stroke="var(--color-trend)"
          strokeWidth={1.5}
          dot={false}
          activeDot={{
            r: 2.5,
            fill: "var(--background)",
            stroke: "var(--color-trend)",
            strokeWidth: 1.5,
          }}
          isAnimationActive={false}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </LineChart>
    </ChartContainer>
  )
}

function MetricCell({
  metric,
  index,
  isLast,
}: {
  metric: InventoryMetric
  index: number
  isLast: boolean
}) {
  // 手机窄屏顶部横滑一排（沿首页 KPI 条惯例）：每格固定宽度、保留完整文字；
  // sm–lg 为 2×2（第 3 格换新行、不画左竖线），lg 起恢复 4 列等宽。
  const leadingDividerVisibility =
    index === 0 ? null : index === 2 ? "block sm:hidden lg:block" : "block"
  const leadingInset =
    index === 0 ? "ps-1.5" : index === 2 ? "ps-2 sm:ps-1.5 lg:ps-5" : "ps-2 sm:ps-5"

  return (
    <div
      className={cn(
        "border-border/70 flex min-h-0 w-[150px] shrink-0 self-stretch py-4 sm:w-full sm:min-w-0 lg:py-0",
        isLast ? "pr-2" : "pe-2 sm:pe-5",
        index >= 2 && "border-t-0 sm:border-t lg:border-t-0"
      )}
    >
      {leadingDividerVisibility && (
        <div
          className={cn(
            "bg-border/70 mb-2 h-18 w-px shrink-0 self-center",
            leadingDividerVisibility
          )}
          aria-hidden
        />
      )}
      <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col", leadingInset)}>
        <div className="mb-2 flex min-w-0 items-center gap-2">
          {metric.icon}
          <span className="text-xs font-medium whitespace-nowrap">
            {metric.label}
          </span>
        </div>

        <div className="flex min-h-0 items-stretch gap-0">
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 pr-1 sm:pr-5">
            <span className="text-xl font-semibold">{metric.value}</span>
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              {metric.delta ? (
                <Badge variant={toneBadgeVariant[metric.tone]} size="sm">
                  {metric.delta}
                </Badge>
              ) : null}
              <span className="text-muted-foreground min-w-0 text-xs leading-snug break-words">
                {metric.summary}
              </span>
            </div>
          </div>
          {/* 手机 2×2 每格约 169px：小走势图隐藏，把宽度让给文字；sm 起（≥640）恢复。 */}
          <div className="hidden shrink-0 items-end justify-center pt-2 sm:flex">
            <MiniTrendChart metric={metric} />
          </div>
        </div>
      </div>
    </div>
  )
}

type ChartProps = {
  /** 期间页签；不传则用模块自带的 Week/Month/Year。 */
  periods?: { value: string; label: string }[]
  /** 每个期间对应的四格指标；不传则用模块自带的 demo。 */
  metricsByPeriod?: Record<string, InventoryMetric[]>
  /** 每个期间对应的底部说明。 */
  summariesByPeriod?: Record<string, string>
  title?: string
  description?: string
  /** 标题右侧的附加控件（如年份筛选），不传则不渲染。 */
  headerExtra?: ReactNode
  /** 底栏右侧的控件（替代模块自带的「查看完整分析」死按钮）。 */
  footerExtra?: ReactNode
  /** 受控选中期间；计划页用页面顶部的年份切换驱动。 */
  selectedPeriod?: string
  /** 计划页沿用页面顶部的年份切换，关掉块自带的期间页签，避免两处切换。 */
  showPeriodTabs?: boolean
}

export function Chart({
  periods = PERIODS as unknown as { value: string; label: string }[],
  metricsByPeriod = inventoryMetrics as unknown as Record<
    string,
    InventoryMetric[]
  >,
  summariesByPeriod = inventorySummaries as unknown as Record<string, string>,
  title = "Catalog Health",
  description,
  headerExtra,
  footerExtra,
  selectedPeriod: selectedPeriodProp,
  showPeriodTabs = true,
}: ChartProps = {}) {
  const [internalPeriod, setInternalPeriod] = useState<string>(periods[0].value)
  const selectedPeriod = selectedPeriodProp ?? internalPeriod
  const metrics = metricsByPeriod[selectedPeriod] ?? []

  return (
    <Frame className="text-foreground w-full">
      <FramePanel className="isolate overflow-visible [&::before]:z-0">
        {/* Dot field, anchored at the top and fading out by the middle */}
        <DotField className="text-muted-foreground rounded-[calc(var(--frame-radius)-1px)] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />

        <div className="relative z-10">
          {/* Header */}
          <div className="flex flex-col gap-4 px-1.5 pt-1 pb-1 sm:flex-row sm:items-start sm:justify-between">
            <div className="mb-5 flex min-w-0 flex-col gap-1">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">{title}</h2>
                {headerExtra}
              </div>
              {description && (
                <p className="text-muted-foreground text-xs">{description}</p>
              )}
            </div>

            {showPeriodTabs ? (
            <Tabs
              value={selectedPeriod}
              onValueChange={(value) => setInternalPeriod(value as PeriodKey)}
              className="w-full shrink-0 sm:w-auto"
            >
              <TabsList className="grid h-9 w-full grid-cols-3 sm:w-auto">
                {periods.map((period) => (
                  <TabsTrigger
                    key={period.value}
                    value={period.value}
                    className="text-xs sm:min-w-16"
                  >
                    {period.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            ) : null}
          </div>


          {/* Stats：手机端顶部横滑一排，sm 起 2×2，lg 起 4 列 */}
          <div className="no-scrollbar flex items-stretch overflow-x-auto sm:grid sm:grid-cols-2 lg:grid-cols-4">
            {metrics.map((metric, index) => (
              <MetricCell
                key={metric.id}
                metric={metric}
                index={index}
                isLast={index === metrics.length - 1}
              />
            ))}
          </div>
        </div>
      </FramePanel>

      {/* Footer */}
      <FrameFooter className="px-4 py-1.5! sm:flex-row sm:items-center sm:justify-between">
        <FrameDescription className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <HelpCircleIcon
        className="size-3.5 shrink-0"
        aria-hidden="true"
      />
          {summariesByPeriod[selectedPeriod]}
        </FrameDescription>
        {footerExtra ? (
          <div className="shrink-0">{footerExtra}</div>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="hover:text-primary -me-2 shrink-0"
          >
            查看完整分析
            <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
          </Button>
        )}
      </FrameFooter>
    </Frame>
  )
}