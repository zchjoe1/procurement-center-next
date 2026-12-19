"use client"

import { useId } from "react"

/**
 * 平滑曲线迷你走势（Catmull-Rom 转贝塞尔），沿用老版报表中心 spark() 的算法。
 * 涨用红、跌用绿（国内行情习惯），色走全站 token：涨 --destructive、跌 --success，
 * 与旁边的涨跌数字、短条同源，不在这一层另写色阶。
 * `up` 跟着同一行的涨跌读数走（不是另算一个方向），否则会出现红数字配绿线；
 * 读数为平盘时传 `flat`，走中性灰，免得一条红线暗示它在涨。
 */
export function Sparkline({
  values,
  up,
  flat,
  area = true,
  className,
  width = 120,
  height = 30,
}: {
  values: number[]
  up?: boolean
  /** 平盘：线走中性灰，不参与红绿。 */
  flat?: boolean
  /** 是否画底部渐变面积。默认画；周报卡片里只画线，避免在窄卡里变成色块。 */
  area?: boolean
  className?: string
  width?: number
  height?: number
}) {
  const rawId = useId()
  const gid = `spark${rawId.replace(/[^a-zA-Z0-9]/g, "")}`
  const data = values.map(Number).filter((v) => Number.isFinite(v))
  if (data.length < 2) {
    return (
      <div
        className={`text-muted-foreground/60 flex items-center justify-center text-xs ${className ?? ""}`}
      >
        积累中
      </div>
    )
  }
  const max = Math.max(...data)
  const min = Math.min(...data)
  const rng = max - min || 1
  const pts = data.map((d, i) => ({
    x: (i / (data.length - 1)) * width,
    y: height - ((d - min) / rng) * (height - 6) - 3,
  }))
  let line = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] || p2
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    line += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`
  }
  const areaPath = `${line} L${width},${height} L0,${height} Z`
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={`block h-full w-full ${
        flat
          ? "text-muted-foreground/45"
          : up
            ? "text-destructive"
            : "text-success"
      } ${className ?? ""}`}
      role="img"
      aria-label={flat ? "走势走平" : up ? "走势偏强" : "走势偏弱"}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {area ? <path d={areaPath} fill={`url(#${gid})`} /> : null}
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
