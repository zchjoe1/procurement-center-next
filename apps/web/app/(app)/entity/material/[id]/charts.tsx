"use client"

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { Area, AreaChart, ReferenceLine, XAxis, YAxis } from "recharts"

const stockChartConfig = {
  qty: { label: "现存量（吨）", color: "var(--color-emerald-600)" },
} satisfies ChartConfig

const priceChartConfig = {
  price: { label: "加权含税单价（元/吨）", color: "var(--color-indigo-500)" },
} satisfies ChartConfig

export function StockTrendChart({
  data,
  safetyTon,
}: {
  data: Array<{ date: string; qty: number }>
  safetyTon: number
}) {
  return (
    <ChartContainer config={stockChartConfig} className="h-32 w-full">
      <AreaChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: -12 }}>
        <defs>
          <linearGradient id="stockFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-emerald-600)" stopOpacity={0.22} />
            <stop offset="100%" stopColor="var(--color-emerald-600)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 10 }}
          minTickGap={16}
        />
        <YAxis hide domain={[0, "auto"]} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ReferenceLine
          y={safetyTon}
          stroke="var(--color-slate-300)"
          strokeDasharray="3 3"
        />
        <Area
          type="monotone"
          dataKey="qty"
          stroke="var(--color-emerald-600)"
          strokeWidth={2}
          fill="url(#stockFill)"
          dot={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </ChartContainer>
  )
}

export function PriceTrendChart({
  data,
  avgPrice,
}: {
  data: Array<{ ym: string; price: number }>
  avgPrice: number | null
}) {
  return (
    <ChartContainer config={priceChartConfig} className="h-32 w-full">
      <AreaChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: -12 }}>
        <defs>
          <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-indigo-500)" stopOpacity={0.22} />
            <stop offset="100%" stopColor="var(--color-indigo-500)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis
          dataKey="ym"
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 10 }}
          tickFormatter={(v: string) => v.slice(5) + "月"}
          minTickGap={14}
        />
        <YAxis hide domain={["dataMin - 100", "dataMax + 100"]} />
        <ChartTooltip content={<ChartTooltipContent />} />
        {avgPrice !== null && (
          <ReferenceLine
            y={avgPrice}
            stroke="var(--color-slate-300)"
            strokeDasharray="3 3"
          />
        )}
        <Area
          type="monotone"
          dataKey="price"
          stroke="var(--color-indigo-500)"
          strokeWidth={2}
          fill="url(#priceFill)"
          dot={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </ChartContainer>
  )
}
