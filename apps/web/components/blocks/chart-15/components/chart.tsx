"use client"

import { useEffect, useId, useState, type ComponentProps, type ReactNode } from "react"
import { Frame, FramePanel } from "@/components/reui/frame"
import { Badge } from "@/components/reui/badge"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Area, AreaChart, ResponsiveContainer, Tooltip } from "recharts"

// ReUI chart-15 的四色板（官方三色 emerald/blue/violet + 第四张 amber）。
const TILE_COLORS = [
  "var(--color-emerald-500)",
  "var(--color-blue-500)",
  "var(--color-violet-500)",
  "var(--color-amber-500)",
] as const

const toneBadgeVariant: Record<
  "positive" | "negative" | "warning" | "neutral",
  ComponentProps<typeof Badge>["variant"]
> = {
  positive: "success-light",
  negative: "destructive-light",
  warning: "warning-light",
  neutral: "secondary",
}

export type KpiTrendMetric = {
  id: string
  label: string
  period?: string
  value: string
  /** tooltip 数值单位；缺省沿用官方 demo 的万元口径。 */
  unit?: string
  delta?: string
  tone?: "positive" | "negative" | "warning" | "neutral"
  summary?: string
  icon?: ReactNode
  chartData: { marker?: string; value: number }[]
}

type ChartProps = {
  periods: { value: string; label: string }[]
  metricsByPeriod: Record<string, KpiTrendMetric[]>
  title?: string
  description?: string
  headerExtra?: ReactNode
  footerExtra?: ReactNode
  selectedPeriod?: string
  showPeriodTabs?: boolean
}

function TrendTile({
  metric,
  index,
  canHover,
}: {
  metric: KpiTrendMetric
  index: number
  canHover: boolean
}) {
  const uid = useId().replace(/:/g, "")
  const gradientId = `kpi-trend-${uid}-${index}`
  const color = TILE_COLORS[index % TILE_COLORS.length]

  return (
    <Frame
      variant="ghost"
      className="w-72 shrink-0 snap-start self-stretch sm:w-full"
    >
      <FramePanel className="flex h-full flex-col gap-3">
        {/* Header：官方 chart-15 的彩色图标 + 标题 */}
        <div className="flex items-center gap-2">
          {metric.icon ? (
            <span style={{ color }} className="[&_svg]:size-5">
              {metric.icon}
            </span>
          ) : null}
          <span className="text-sm font-semibold">{metric.label}</span>
        </div>

        {/* Chart + value：官方 chart-15 的「左数值右渐变面积图」 */}
        <div className="flex items-end justify-between gap-2.5">
          <div className="flex min-w-0 flex-col gap-px pb-2">
            {metric.delta ? (
              <Badge variant={toneBadgeVariant[metric.tone ?? "neutral"]} size="sm">
                {metric.delta}
              </Badge>
            ) : (
              <div
                className="text-muted-foreground max-w-full truncate text-xs whitespace-nowrap"
                title={metric.period || metric.summary || undefined}
              >
                {metric.period || metric.summary || ""}
              </div>
            )}
            <div className="text-foreground text-lg font-semibold tracking-tight whitespace-nowrap tabular-nums sm:text-xl">
              {metric.value}
            </div>
          </div>

          {metric.chartData.length > 0 ? (
            <div className="relative h-12 w-20 shrink-0 sm:h-14 sm:w-full sm:max-w-32">
              <ResponsiveContainer
                width="100%"
                height="100%"
                initialDimension={{ width: 96, height: 48 }}
              >
                <AreaChart
                  data={metric.chartData}
                  margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
                >
                  <defs>
                    <linearGradient
                      id={gradientId}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={color} stopOpacity={0.3} />
                      <stop offset="100%" stopColor={color} stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  {canHover ? (
                    <Tooltip
                      isAnimationActive={false}
                      cursor={{
                        stroke: color,
                        strokeWidth: 1,
                        strokeDasharray: "2 2",
                      }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const point = payload[0].payload as {
                            marker?: string
                            value: number
                          }
                          return (
                            <div className="bg-popover border-border pointer-events-none rounded-md border p-2 shadow-lg backdrop-blur-sm">
                              <p className="text-muted-foreground text-[10px]">
                                {metric.label}
                                {point.marker ? ` / ${point.marker}` : ""}
                              </p>
                              <p className="text-popover-foreground text-sm font-semibold tabular-nums">
                                {point.value.toLocaleString("zh-CN")}
                                {metric.unit ??
                                  (metric.id === "rows" ? " 条" : " 万元")}
                              </p>
                            </div>
                          )
                        }
                        return null
                      }}
                    />
                  ) : null}
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={color}
                    fill={`url(#${gradientId})`}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    activeDot={{
                      r: 4,
                      fill: color,
                      stroke: "white",
                      strokeWidth: 2,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : null}
        </div>
      </FramePanel>
    </Frame>
  )
}

export function Chart({
  periods,
  metricsByPeriod,
  title = "",
  description,
  headerExtra,
  footerExtra,
  selectedPeriod: selectedPeriodProp,
  showPeriodTabs = true,
}: ChartProps) {
  const [internalPeriod, setInternalPeriod] = useState<string>(periods[0].value)
  const selectedPeriod = selectedPeriodProp ?? internalPeriod
  const metrics = metricsByPeriod[selectedPeriod] ?? []
  // 手机横滑时手指碰到走势图会弹 tooltip 盖住内容，仅桌面启用 hover。
  const [canHover, setCanHover] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)")
    const sync = () => setCanHover(mq.matches)
    sync()
    mq.addEventListener("change", sync)
    return () => mq.removeEventListener("change", sync)
  }, [])

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      {/* 四卡上方独立工具条：轻量下划线页签 + 年份/导出等按钮，手机端不堆灰块 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {title || description || headerExtra ? (
          <div className="flex min-w-0 items-center gap-2">
            {title ? <h2 className="text-sm font-semibold">{title}</h2> : null}
            {headerExtra}
            {description ? (
              <p className="text-muted-foreground text-xs">{description}</p>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {showPeriodTabs ? (
            <Tabs
              value={selectedPeriod}
              onValueChange={(value) => setInternalPeriod(value)}
              className="shrink-0"
            >
              <TabsList variant="line" className="h-8 gap-4 sm:gap-1">
                {periods.map((period) => (
                  <TabsTrigger
                    key={period.value}
                    value={period.value}
                    className="px-0.5 text-xs sm:min-w-16 sm:px-1.5"
                  >
                    {period.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          ) : null}
          {footerExtra}
        </div>
      </div>

      {/* 四卡直接平铺：手机横滑一排，sm 起 2×2，lg 起 4 列 */}
      <div className="no-scrollbar flex snap-x snap-mandatory scroll-smooth items-stretch gap-4 overflow-x-auto sm:grid sm:grid-cols-2 sm:snap-none lg:grid-cols-4 sm:overflow-visible">
        {metrics.map((metric, index) => (
          <TrendTile
            key={metric.id}
            metric={metric}
            index={index}
            canHover={canHover}
          />
        ))}
      </div>

    </div>
  )
}
