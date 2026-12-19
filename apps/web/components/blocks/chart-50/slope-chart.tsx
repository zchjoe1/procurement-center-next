"use client"

import { useId, useMemo, useState, type CSSProperties } from "react"
import { cn } from "cn"
import { useReducedMotion } from "motion/react"
import { Line, LineChart, XAxis, YAxis, type CurveProps } from "recharts"

import {
  ChartContainer,
  type ChartConfig,
} from "@/components/ui/chart"

import {
  daysFor,
  formatDays,
  formatTons,
  TIER_ORDER,
  WINDOW_DAYS,
  type Basis,
  type Runway,
} from "./data"
import { TIER_COLOR, TIER_TONE } from "./value-faces"

const CHART_CONFIG = {
  runway: { label: "Runway" },
} satisfies ChartConfig

const MARGIN = { top: 4, right: 184, bottom: 4, left: 156 }
/** Where each line bends: a short flat run at both ends, an S-curve between. */
const X_STOPS = [0, 0.06, 0.94, 1] as const
const ROW = 32
/** Bar length for a full window of runway. */
const BAR = 96
const BAR_X = 54
/** Long and eased, so even the heaviest line glides into its new row. */
const MOVE_MS = 850

/** Stroke opacity per tier at rest; the at-risk lines carry the read. */
const TIER_OPACITY = {
  critical: 1,
  watch: 0.9,
  healthy: 0.35,
  unknown: 0.5,
} as const

/** Beads per line and loop length: critical runs out sooner, so it runs faster. */
const BEADS = { critical: 3, watch: 2, healthy: 1, unknown: 0 } as const
const BEAD_SECONDS = {
  critical: 5.2,
  watch: 7.6,
  healthy: 9,
  unknown: 9,
} as const

/**
 * Beads ride each at-risk line toward its runway on offset-path. One CSS loop
 * per bead, resting invisible at 0%; off when reduced or frozen.
 */
const LINE_STYLE = `
@keyframes c50-bead {
  0% { offset-distance: 0%; opacity: 0; }
  12%, 88% { opacity: 1; }
  100% { offset-distance: 100%; opacity: 0; }
}
.c50-bead { offset-rotate: 0deg; animation: c50-bead var(--c50-dur) linear var(--c50-delay) infinite; }
@media (prefers-reduced-motion: reduce) { .c50-bead { display: none; } }
html[data-demo="frozen"] .c50-bead { display: none; }
`

/** Left rows never change: materials ranked by last-month outbound, heaviest on top. */
function leftRankOf(runways: Runway[]) {
  return new Map(
    [...runways]
      .sort((a, b) => b.requests - a.requests)
      .map((item, index) => [item.id, index] as const)
  )
}

/** One row per stop; each material's value is its row index there. */
function buildData(runways: Runway[], leftRank: Map<string, number>, rightOrder: string) {
  const rightRank = new Map(
    rightOrder.split(",").map((id, index) => [id, index])
  )
  return X_STOPS.map((x) => ({
    x,
    ...Object.fromEntries(
      runways.map((item) => [
        item.id,
        x < 0.5 ? leftRank.get(item.id) : rightRank.get(item.id),
      ])
    ),
  }))
}

type Point = { x: number; y: number }

function pointsOf(points: CurveProps["points"]): Point[] {
  return (points ?? []).map((point) => ({ x: point.x ?? 0, y: point.y ?? 0 }))
}

function pathOf([start, from, to, end]: Point[]) {
  if (!end) return ""
  const pull = (to.x - from.x) / 2
  return `M${start.x},${start.y} L${from.x},${from.y} C${from.x + pull},${from.y} ${to.x - pull},${to.y} ${to.x},${to.y} L${end.x},${end.y}`
}

function barWidth(days: number | null) {
  if (days === null) return 0
  return Math.max(
    2,
    Math.round((Math.min(days, WINDOW_DAYS) / WINDOW_DAYS) * BAR)
  )
}

export function SlopeChart({
  runways,
  basis,
  activeId,
  onHover,
  onSelect,
}: {
  runways: Runway[]
  basis: Basis
  /** The traced service: every other line steps back. */
  activeId: string | null
  onHover: (id: string | null) => void
  onSelect: (id: string) => void
}) {
  const reduced = useReducedMotion()
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "")
  const leftRank = useMemo(() => leftRankOf(runways), [runways])
  const peakRequests = useMemo(
    () => Math.max(1, ...runways.map((item) => item.requests)),
    [runways]
  )
  // Lines that finished their first draw-in; the intro ends when all have.
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(() => new Set())
  const introDone = drawn.size === runways.length
  // null 天数排到末尾，不冒充 0 天断货。
  const rightOrder = [...runways]
    .sort((a, b) => {
      const da = daysFor(a, basis)
      const db = daysFor(b, basis)
      return (da === null ? Infinity : da) - (db === null ? Infinity : db)
    })
    .map((runway) => runway.id)
    .join(",")
  const data = useMemo(
    () => buildData(runways, leftRank, rightOrder),
    [runways, leftRank, rightOrder]
  )
  // Beads rest while lines re-slope, then return once the move settles.
  const [settledOrder, setSettledOrder] = useState(rightOrder)
  const settled = settledOrder === rightOrder
  // Paint order: quiet tiers first, the traced line last.
  const ordered = [...runways].sort(
    (a, b) =>
      Number(a.id === activeId) - Number(b.id === activeId) ||
      TIER_ORDER.indexOf(b.tier) - TIER_ORDER.indexOf(a.tier)
  )
  const dimmed = (id: string) => activeId !== null && activeId !== id

  return (
    <>
      <style>{LINE_STYLE}</style>
      <ChartContainer
        config={CHART_CONFIG}
        // The trace holds until the pointer leaves the chart or picks another
        // line, so crossing the gaps between thin lines never flickers.
        onMouseLeave={() => onHover(null)}
        className="aspect-auto h-118 w-full"
        initialDimension={{ width: 880, height: 472 }}
        role="img"
        aria-label={`缺货跑道图：${runways.length} 个物料，左侧按上月出库、右侧按可支撑天数`}
      >
        <LineChart data={data} margin={MARGIN}>
          <XAxis dataKey="x" type="number" domain={[0, 1]} hide />
          <YAxis
            type="number"
            domain={[-0.5, runways.length - 0.5]}
            reversed
            hide
          />
          {ordered.map((runway) => {
            const tone = TIER_TONE[runway.tier]
            const traced = activeId === runway.id
            const primary = daysFor(runway, basis)
            const secondary = daysFor(
              runway,
              basis === "now" ? "baseline" : "now"
            )
            const handlers = {
              onMouseEnter: () => onHover(runway.id),
              onClick: () => onSelect(runway.id),
            }
            return (
              <Line
                key={runway.id}
                dataKey={runway.id}
                type="linear"
                strokeWidth={1.5 + (runway.requests / peakRequests) * 7}
                strokeOpacity={
                  dimmed(runway.id)
                    ? 0.06
                    : traced
                      ? 1
                      : TIER_OPACITY[runway.tier]
                }
                legendType="none"
                activeDot={false}
                isAnimationActive={!reduced}
                animationDuration={MOVE_MS}
                animationEasing="ease-in-out"
                // The first draw-in staggers busiest first; later moves start at once.
                animationBegin={
                  introDone ? 0 : 80 + (leftRank.get(runway.id) ?? 0) * 40
                }
                onAnimationEnd={() => {
                  setSettledOrder(rightOrder)
                  setDrawn((current) =>
                    current.has(runway.id)
                      ? current
                      : new Set(current).add(runway.id)
                  )
                }}
                shape={(props: CurveProps) => {
                  const points = pointsOf(props.points)
                  const d = pathOf(points)
                  const start = points[0] ?? { x: 0, y: 0 }
                  const end = points[points.length - 1] ?? start
                  // ⛔ SVG 渐变 id 必须纯 ASCII：物料名含中文/全角括号，
                  // Safari 解析 url(#中文) 会失败→渐变找不到→线全消失。
                  // 用 id 的 ASCII 安全的二进制 hash，hover 重排也不变。
                  let hash = 0
                  for (let i = 0; i < runway.id.length; i++)
                    hash = (hash * 31 + runway.id.charCodeAt(i)) | 0
                  const trail = `${uid}-line${(hash >>> 0).toString(36)}-trail`
                  const width = Number(props.strokeWidth ?? 1)
                  const beads =
                    introDone &&
                    settled &&
                    !reduced &&
                    !dimmed(runway.id) &&
                    (runway.tier !== "healthy" || traced)
                      ? BEADS[runway.tier]
                      : 0
                  const seconds = BEAD_SECONDS[runway.tier]
                  return (
                    <g>
                      {/* Every line is a ribbon: a tint where its traffic
                          starts, building to full colour at its runway. */}
                      <defs>
                        <linearGradient
                          id={trail}
                          gradientUnits="userSpaceOnUse"
                          x1={start.x}
                          x2={end.x}
                          y1={0}
                          y2={0}
                        >
                          <stop
                            offset="0%"
                            stopColor={TIER_COLOR[runway.tier]}
                            stopOpacity={0.3}
                          />
                          <stop
                            offset="55%"
                            stopColor={TIER_COLOR[runway.tier]}
                            stopOpacity={0.7}
                          />
                          <stop
                            offset="100%"
                            stopColor={TIER_COLOR[runway.tier]}
                          />
                        </linearGradient>
                      </defs>
                      {traced ? (
                        // A wide, faint halo of the same ribbon reads as glow.
                        <path
                          d={d}
                          fill="none"
                          stroke={`url(#${trail})`}
                          strokeWidth={width + 10}
                          strokeOpacity={0.12}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="pointer-events-none"
                        />
                      ) : null}
                      {/* Safari 兜底：渐变 url(#id) 若解析失败，这条淡色分级线
                          保证斜坡不消失；正常浏览器由上面的渐变线主导（原版观感）。 */}
                      <path
                        d={d}
                        fill="none"
                        stroke={TIER_COLOR[runway.tier]}
                        strokeWidth={width}
                        strokeOpacity={0.12}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="pointer-events-none"
                      />
                      <path
                        // Recharts measures this path to draw the line in on mount.
                        ref={props.pathRef}
                        d={d}
                        fill="none"
                        strokeWidth={width}
                        stroke={`url(#${trail})`}
                        strokeOpacity={props.strokeOpacity}
                        // Recharts' dash draws the line in once; after that its
                        // length can be stale from a resize and would clip the end.
                        strokeDasharray={
                          drawn.has(runway.id)
                            ? undefined
                            : props.strokeDasharray
                        }
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="transition-[stroke-opacity] duration-300 motion-reduce:transition-none"
                      />
                      {Array.from({ length: beads }, (_, bead) => (
                        <circle
                          key={bead}
                          cx={0}
                          cy={0}
                          r={Math.min(4, width / 2 + 1.5)}
                          stroke="var(--background)"
                          strokeWidth={1.5}
                          className={cn(
                            "c50-bead pointer-events-none",
                            tone.fill
                          )}
                          style={
                            {
                              offsetPath: `path("${d}")`,
                              "--c50-dur": `${seconds}s`,
                              "--c50-delay": `${-((seconds * bead) / beads)}s`,
                            } as CSSProperties
                          }
                        />
                      ))}
                      {/* A wider invisible stroke makes thin lines easy to hover. */}
                      <path
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={Math.max(width + 10, 18)}
                        className="cursor-pointer"
                        {...handlers}
                      />
                    </g>
                  )
                }}
                dot={({ cx, cy, index }) => {
                  if (cx == null || cy == null) return null
                  // Columns never move, so x snaps to a whole pixel; y stays
                  // fractional so labels glide with their line.
                  const x = Math.round(cx)
                  const y = cy
                  const quiet = dimmed(runway.id)
                  if (index === 0) {
                    return (
                      <g
                        key="left"
                        className={cn(
                          "cursor-pointer transition-opacity duration-200 motion-reduce:transition-none",
                          quiet && "opacity-25"
                        )}
                        {...handlers}
                      >
                        <rect
                          x={x - MARGIN.left}
                          y={y - ROW / 2}
                          width={MARGIN.left}
                          height={ROW}
                          fill="transparent"
                        />
                        <text
                          x={x - 10}
                          y={y}
                          textAnchor="end"
                          dominantBaseline="central"
                          className="text-xs"
                        >
                          <tspan className="fill-foreground font-mono">
                            {runway.label}
                          </tspan>
                          <tspan
                            dx={6}
                            className="fill-muted-foreground tabular-nums"
                          >
                            {formatTons(runway.requests)}
                          </tspan>
                        </text>
                      </g>
                    )
                  }
                  if (index !== X_STOPS.length - 1) return null
                  return (
                    <g
                      key="right"
                      className={cn(
                        "cursor-pointer transition-opacity duration-200 motion-reduce:transition-none",
                        quiet && "opacity-25"
                      )}
                      {...handlers}
                    >
                      <rect
                        x={x}
                        y={y - ROW / 2}
                        width={MARGIN.right}
                        height={ROW}
                        fill="transparent"
                      />
                      <text
                        x={x + 10}
                        y={y}
                        dominantBaseline="central"
                        className="fill-foreground text-xs font-medium tabular-nums"
                      >
                        {formatDays(primary)}
                      </text>
                      <rect
                        x={x + BAR_X}
                        y={y - 3}
                        width={BAR}
                        height={6}
                        rx={3}
                        className="fill-muted"
                      />
                      {/* The other runway as a faint ghost, the chosen one solid. */}
                      <rect
                        x={x + BAR_X}
                        y={y - 3}
                        width={barWidth(secondary)}
                        height={6}
                        rx={3}
                        fillOpacity={0.25}
                        className={tone.fill}
                      />
                      <rect
                        x={x + BAR_X}
                        y={y - 3}
                        width={barWidth(primary)}
                        height={6}
                        rx={3}
                        fillOpacity={runway.tier === "healthy" ? 0.4 : 1}
                        className={tone.fill}
                      />
                    </g>
                  )
                }}
              />
            )
          })}
        </LineChart>
      </ChartContainer>
    </>
  )
}