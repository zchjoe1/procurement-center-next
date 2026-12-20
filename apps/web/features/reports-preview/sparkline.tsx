"use client"

import { useId } from "react"
import { Area, AreaChart, ResponsiveContainer } from "recharts"

/**
 * 平滑曲线迷你走势（ReCharts 原生 AreaChart，monotone 平滑 + 底部渐变面积）。
 * 涨用红、跌用绿（国内行情习惯），色走全站 token：涨 --destructive、跌 --success，
 * 与旁边的涨跌数字同源，不在这一层另写色阶。
 * `up` 跟着同一行的涨跌读数走（不是另算一个方向），否则会出现红数字配绿线；
 * 读数为平盘时传 `flat`，走中性灰，免得一条红线暗示它在涨。
 */
export function Sparkline({
  values,
  up,
  flat,
  area = true,
  className,
}: {
  values: number[]
  up?: boolean
  /** 平盘：线走中性灰，不参与红绿。 */
  flat?: boolean
  /** 是否画底部渐变面积。默认画；周报卡片里只画线，避免在窄卡里变成色块。 */
  area?: boolean
  className?: string
}) {
  const rawId = useId()
  const gid = `spark${rawId.replace(/[^a-zA-Z0-9]/g, "")}`
  const data = values
    .map(Number)
    .filter((v) => Number.isFinite(v))
    .map((v, i) => ({ i, v }))
  if (data.length < 2) {
    return (
      <div
        className={`text-muted-foreground/60 flex items-center justify-center text-xs ${className ?? ""}`}
      >
        积累中
      </div>
    )
  }
  const tone = flat
    ? "text-muted-foreground/45"
    : up
      ? "text-destructive"
      : "text-success"
  return (
    <span
      role="img"
      aria-label={flat ? "走势走平" : up ? "走势偏强" : "走势偏弱"}
      className={`block h-full w-full ${tone} ${className ?? ""}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 3, right: 0, bottom: 3, left: 0 }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity={0.22} />
              <stop offset="100%" stopColor="currentColor" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="v"
            stroke="currentColor"
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill={area ? `url(#${gid})` : "none"}
            fillOpacity={1}
            dot={false}
            activeDot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </span>
  )
}
