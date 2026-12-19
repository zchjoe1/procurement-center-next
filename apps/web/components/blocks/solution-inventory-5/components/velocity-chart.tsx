"use client"

import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { ChartContainer, ChartTooltip } from "@/components/ui/chart"
import { velocityConfig, velocityData } from "./data"
import { TrendingUp } from "lucide-react"

// Custom tooltip, adapted from chart-29
const CustomTooltip = ({
  active,
  payload,
}: {
  active?: boolean
  payload?: {
    dataKey: string
    color: string
    value: number
    payload: { category: string }
  }[]
}) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-popover min-w-[180px] rounded-lg border p-4 shadow-lg backdrop-blur-sm">
        <div className="text-popover-foreground border-border/50 mb-3 border-b pb-2 text-sm font-semibold">
          {payload[0].payload.category}
        </div>
        <div className="space-y-1.5">
          {payload.map((item) => (
            <div
              key={item.dataKey}
              className="flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-2">
                <div
                  className="size-2 rounded-sm"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-muted-foreground text-xs font-medium">
                  {velocityConfig[item.dataKey as keyof typeof velocityConfig]
                    ?.label || item.dataKey}
                </span>
              </div>
              <span className="text-popover-foreground text-sm font-semibold">
                {item.value.toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    )
  }
  return null
}

const DottedBackgroundPattern = () => (
  <pattern
    id="velocity-pattern-dots"
    x="0"
    y="0"
    width="10"
    height="10"
    patternUnits="userSpaceOnUse"
  >
    <circle
      className="text-muted dark:text-muted/40"
      cx="2"
      cy="2"
      r="1"
      fill="currentColor"
    />
  </pattern>
)

export function VelocityChart() {
  return (
    <Frame dense className="h-full w-full">
      <FrameHeader className="flex-row items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <FrameTitle className="text-base font-semibold tracking-tight capitalize">
            采购趋势
          </FrameTitle>
          <FrameDescription className="text-xs">
            各品类采购金额 · 近 7 天
          </FrameDescription>
        </div>
        <Badge variant="success-light" className="gap-1 border-none">
          <TrendingUp className="size-3.5" aria-hidden="true" />
          <span>14.2%</span>
        </Badge>
      </FrameHeader>

      <FramePanel className="flex flex-1 flex-col">
        <ChartContainer config={velocityConfig} className="h-[400px] w-full">
          <AreaChart
            accessibilityLayer
            data={velocityData}
            margin={{ top: 16, right: 12, left: 8, bottom: 0 }}
          >
            <defs>
              <DottedBackgroundPattern />
              <linearGradient id="velocity-area-fill" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="var(--color-purple-500)"
                  stopOpacity={0.24}
                />
                <stop
                  offset="100%"
                  stopColor="var(--color-purple-500)"
                  stopOpacity={0.02}
                />
              </linearGradient>
            </defs>
            <rect
              x="0"
              y="0"
              width="100%"
              height="85%"
              fill="url(#velocity-pattern-dots)"
            />
            <CartesianGrid
              vertical={false}
              strokeDasharray="3 3"
              className="stroke-border/50"
            />
            <XAxis
              dataKey="category"
              tickLine={false}
              tickMargin={10}
              axisLine={false}
              tickFormatter={(value) => value.slice(0, 4)}
            />
            <YAxis hide domain={[0, "dataMax"]} />
            <ChartTooltip cursor={false} content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="velocity"
              stroke="var(--color-purple-500)"
              strokeWidth={2}
              fill="url(#velocity-area-fill)"
              dot={{ r: 3, fill: "var(--color-purple-500)", strokeWidth: 0 }}
              activeDot={{ r: 5 }}
            />
          </AreaChart>
        </ChartContainer>
      </FramePanel>
    </Frame>
  )
}