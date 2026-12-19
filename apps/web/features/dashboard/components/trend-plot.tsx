"use client"

/**
 * 采购额双曲线：今年 vs 去年同月。
 *
 * 图形语言与色板沿用 ReUI `chart-22`（Revenue Trend）：
 * 主序列用 violet 实线 + 淡面积，基线用 muted 灰虚线，峰值用 orange 标注。
 * 数据契约仍是本项目的 `cur/prev/yoy`，不引入 chart-22 的 SaaS 收入语义。
 *
 * ⛔ 别改成堆叠面积图：堆叠语义是「总量 = 各层之和」，今年 + 去年相加没有意义。
 */
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Label,
  Line,
  ReferenceDot,
  XAxis,
  YAxis,
} from "recharts"

import {
  chartConfig as reuiChartConfig,
  SeriesMark,
} from "@/components/blocks/chart-22/components/value-faces"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"

import type { TrendMonth } from "../trend-types"

const formatWan = (value: number) => value.toLocaleString("zh-CN")

export function TrendPlot({
  months,
  year,
}: {
  months: TrendMonth[]
  year: number
}) {
  const config = {
    cur: { label: `${year} 年`, color: reuiChartConfig.net.color },
    prev: { label: `${year - 1} 年`, color: reuiChartConfig.compare.color },
  } satisfies ChartConfig

  // 峰值只在已经发生的月份里找，不把去年同月的空档算进来。
  const peak = months.reduce<TrendMonth | null>(
    (best, month) =>
      month.cur != null && (best?.cur == null || month.cur > best.cur)
        ? month
        : best,
    null
  )

  return (
    <ChartContainer
      config={config}
      className="aspect-auto h-full max-h-full min-h-[220px] w-full flex-1"
    >
      <ComposedChart
        accessibilityLayer
        data={months}
        margin={{ top: 28, right: 8, bottom: 0, left: 4 }}
      >
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={8}
        />
        <YAxis
          width={48}
          tickLine={false}
          axisLine={false}
          tickMargin={4}
          tickFormatter={(value: number) => formatWan(value)}
        />
        <ChartTooltip
          cursor={{ strokeDasharray: "3 3" }}
          content={
            <ChartTooltipContent
              indicator="line"
              className="min-w-44"
              labelFormatter={(value) => (
                <div className="mb-0.5 border-b border-border/50 pb-2">
                  <span className="text-xs font-medium">{value}</span>
                </div>
              )}
              formatter={(value, name, item) => {
                const key = name as keyof typeof config
                const yoy = (item?.payload as TrendMonth | undefined)?.yoy
                return (
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <SeriesMark
                        series={key === "cur" ? "net" : "compare"}
                      />
                      <span className="text-muted-foreground">
                        {config[key]?.label ?? name}
                      </span>
                    </div>
                    <span className="font-semibold text-foreground tabular-nums">
                      {value == null ? "—" : `${formatWan(Number(value))} 万`}
                    </span>
                    {key === "cur" && yoy != null ? (
                      <span
                        className={
                          yoy >= 0
                            ? "text-xs text-success tabular-nums"
                            : "text-xs text-destructive tabular-nums"
                        }
                      >
                        {yoy >= 0 ? "+" : ""}
                        {yoy}%
                      </span>
                    ) : null}
                  </div>
                )
              }}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        {/* 淡面积只给今年：它是被强调的主序列，去年保持纯基线。 */}
        <Area
          type="monotone"
          dataKey="cur"
          legendType="none"
          tooltipType="none"
          stroke="none"
          fill="var(--color-cur)"
          fillOpacity={0.1}
          isAnimationActive={false}
          connectNulls={false}
        />
        <Line
          dataKey="prev"
          type="monotone"
          stroke="var(--color-prev)"
          strokeWidth={1.5}
          strokeDasharray="4 4"
          dot={false}
          activeDot={{ r: 3 }}
          connectNulls={false}
        />
        <Line
          dataKey="cur"
          type="monotone"
          stroke="var(--color-cur)"
          strokeWidth={2.5}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
          connectNulls={false}
        />
        {peak?.cur != null ? (
          <ReferenceDot
            x={peak.label}
            y={peak.cur}
            r={4}
            fill="var(--color-orange-600)"
            stroke="var(--card)"
            strokeWidth={2}
          >
            <Label
              value={`峰值 ${formatWan(peak.cur)} 万`}
              position="top"
              offset={12}
              fill="var(--color-orange-600)"
              className="text-xs font-medium"
            />
          </ReferenceDot>
        ) : null}
      </ComposedChart>
    </ChartContainer>
  )
}
