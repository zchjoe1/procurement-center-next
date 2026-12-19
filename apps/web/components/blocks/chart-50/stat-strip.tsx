"use client"

import { memo, useId, type ReactNode } from "react"
import { Badge, type BadgeProps } from "@/components/reui/badge"

import { Progress } from "@/components/ui/progress"

import {
  formatDays,
  formatTons,
  statsOf,
  type Runway,
} from "./data"
import type { StockoutRunwayPayload } from "@/lib/stockout-runway"
import { TierDot } from "./value-faces"

/** Live tick settles the simulated frame; real values never change. */
const STAT_STYLE = `
@keyframes c50-settle { from { transform: translateY(3px); opacity: 0.35; } }
.c50-settle { animation: c50-settle 420ms cubic-bezier(0.22, 1, 0.36, 1); }
@media (prefers-reduced-motion: reduce) { .c50-settle { animation: none; } }
html[data-demo="frozen"] .c50-settle { animation: none; }
`

type Trend = "worse" | "better" | "steady"

const TREND_BADGE: Record<Trend, BadgeProps["variant"]> = {
  worse: "warning-light",
  better: "outline",
  steady: "outline",
}

function Delta({ trend, text }: { trend: Trend; text: string }) {
  return (
    <Badge variant={TREND_BADGE[trend]} className="tabular-nums">
      {text || "—"}
    </Badge>
  )
}

/** Budget left on a success bar over a hatched track. */
function HatchedProgress({ value, label }: { value: number; label: string }) {
  const hatch = `${useId().replace(/[^a-zA-Z0-9]/g, "")}-hatch`
  return (
    <div className="relative h-1.5 w-full overflow-hidden rounded-full">
      <svg
        aria-hidden="true"
        className="text-muted-foreground/25 absolute inset-0 size-full"
      >
        <defs>
          <pattern
            id={hatch}
            width="4"
            height="4"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="4"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${hatch})`} />
      </svg>
      <Progress
        value={value}
        aria-label={label}
        className="**:data-[slot=progress-indicator]:bg-success relative w-full **:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-track]:bg-transparent"
      />
    </div>
  )
}

function Stat({
  label,
  value,
  unit,
  delta,
  children,
  pulseKey,
}: {
  label: string
  value: string
  unit?: string
  delta: ReactNode
  children: ReactNode
  pulseKey?: number
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 text-center @2xl:ps-6 @2xl:not-first:border-s">
      <div className="flex min-h-5 items-center justify-center gap-2">
        <span className="text-muted-foreground truncate text-xs font-medium">
          {label}
        </span>
        {delta}
      </div>
      <div className="flex items-baseline justify-center gap-1">
        <span
          key={pulseKey ?? value}
          className="c50-settle text-2xl leading-none font-semibold tracking-tight tabular-nums"
        >
          {value}
        </span>
        {unit ? (
          <span className="text-muted-foreground text-sm tabular-nums">
            {unit}
          </span>
        ) : null}
      </div>
      {/* One line of context; every card keeps the same height. */}
      <div className="text-muted-foreground flex h-5 min-w-0 items-center justify-center gap-1.5 overflow-hidden text-xs whitespace-nowrap tabular-nums">
        {children}
      </div>
    </div>
  )
}

/**
 * 四卡数字全部取真值；tick 只驱动 CSS settle 微动（原版 live 观感），
 * 不把模拟漂移冒充成统计数字。
 */
export const StatStrip = memo(function StatStrip({
  runways,
  baseRunways,
  payload,
  tick,
}: {
  runways: Runway[]
  baseRunways: Runway[]
  payload: StockoutRunwayPayload
  tick: number
}) {
  const now = statsOf(baseRunways, payload)
  const watch = baseRunways.filter((item) => item.tier === "watch").length
  const healthy = baseRunways.filter((item) => item.tier === "healthy").length
  const unknown = baseRunways.filter((item) => item.tier === "unknown").length
  const coverage = now.count
    ? Math.round((now.covered / now.count) * 100)
    : 0
  // 模拟帧里紧急档的波动幅度，纯视觉反馈，不改真统计。
  const simCritical = runways.filter((item) => item.tier === "critical").length
  const simDelta = simCritical - now.critical

  return (
    <>
      <style>{STAT_STYLE}</style>
      <div className="grid grid-cols-2 gap-x-6 gap-y-5 @2xl:grid-cols-4">
        <Stat
          label="待补物料"
          value={`${now.count} 项`}
          delta={<Delta trend="worse" text={`缺货 ${now.outCount}`} />}
          pulseKey={tick}
        >
          {baseRunways.length}项
          <span className="inline-flex shrink-0 items-center gap-0.5">
            <TierDot tier="critical" />
            {now.critical}
            <TierDot tier="watch" />
            {watch}
            <TierDot tier="healthy" />
            {healthy}
            <TierDot tier="unknown" />
            {unknown}
          </span>
        </Stat>
        <Stat
          label="最快断货"
          value={formatDays(now.shortestGlobal?.days ?? null)}
          delta={<Delta trend="steady" text="全局" />}
          pulseKey={tick}
        >
          <span className="text-foreground truncate font-mono">
            {now.shortestGlobal?.name || "—"}
          </span>
        </Stat>
        <Stat
          label="缺口合计"
          value={formatTons(now.gapTotalTon)}
          delta={<Delta trend="worse" text="吨" />}
          pulseKey={tick}
        >
          紧急物料占 {formatTons(now.gapAtRiskTon)}
        </Stat>
        <Stat
          label="天数覆盖"
          value={`${coverage}%`}
          delta={<Delta trend="steady" text={`${now.covered}/${now.count}`} />}
          pulseKey={tick}
        >
          <HatchedProgress
            value={coverage}
            label="有上月出库、可算天数的物料占比"
          />
        </Stat>
        <span key={`sim-${tick}`} className="c50-settle sr-only" aria-live="off">
          {simDelta > 0 ? `模拟 +${simDelta}` : simDelta < 0 ? `模拟 ${simDelta}` : "模拟 0"}
        </span>
      </div>
    </>
  )
})