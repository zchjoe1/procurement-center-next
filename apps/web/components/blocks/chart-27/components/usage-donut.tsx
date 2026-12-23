"use client"

import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactElement,
} from "react"
import { cn } from "cn"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import {
  Pie,
  PieChart,
  Sector,
  type PieProps,
  type PieSectorShapeProps,
} from "recharts"

import {
  ChartContainer,
  type ChartConfig,
} from "@/components/ui/chart"

import { totalChangeOf, type Breakdown, type Slice } from "./breakdown"
import { useFrozenDemo } from "./demo-state"
import {
  formatCompact,
  formatCount,
  formatShare,
  formatSignedShare,
} from "./format"
import {
  DONUT_VARIANTS,
  EASE_OUT,
  sceneTransition,
  type SceneDirection,
} from "./scene-motion"

/** One rhythm for every slice, on the house curve: Recharts parses it at
 *  runtime, and its own "ease-out" keyword is an ease-in-out. */
const SLICE_MOTION = {
  animationDuration: 400,
  animationEasing:
    `cubic-bezier(${EASE_OUT.join(", ")})` as PieProps["animationEasing"],
  animationBegin: 0,
} as const

/** The hole's share of the donut's radius; the track sits just inside it. */
const INNER = 0.64

/** The rings as shares of the donut's radius, so it scales with its panel:
 *  the slices, then the thin previous period ring just outside them. */
const RING = {
  inner: `${INNER * 100}%`,
  outer: "88%",
  previousInner: "92%",
  previousOuter: "96%",
}
/** Close to the donut's real size, so the first sweep measures it there. */
const INITIAL_SIZE = { width: 300, height: 300 }

// Slices carry their own fill, so the container needs no colours.
const CONFIG = {} satisfies ChartConfig

/** A hovered slice lifts out from the center while the rest quiet: small and
 *  quick, as it runs tens of times a session; reduced motion keeps the fade. */
const SLICE_HOVER =
  "transition-[scale,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"

/** The hatch every slice wears: a fine diagonal in the card's own tone. */
const HATCH = 6

const isSlice = (value: unknown): value is Slice =>
  typeof value === "object" &&
  value !== null &&
  "key" in value &&
  "visitors" in value

/** Recharts remounts every slice when a Pie prop changes, which would cut
 *  the hover's transition short; slices read the focus from here instead. */
const SliceContext = createContext<{ focus: string | null; patternId: string }>(
  { focus: null, patternId: "" }
)

/** A slice in its hatch, lifted while it holds the focus and quieted while
 *  another does; the previous period ring stays a plain faded tint. */
function SliceShape({
  ring,
  ...props
}: PieSectorShapeProps & { ring: boolean }) {
  const { focus, patternId } = useContext(SliceContext)
  const slice = isSlice(props.payload) ? props.payload : null
  const key = slice?.key ?? null
  const color = slice?.color ?? props.fill
  const lit = focus !== null && key === focus
  const id = `${patternId}-${key}`
  return (
    <g
      style={{ transformOrigin: `${props.cx}px ${props.cy}px` }}
      className={cn(
        SLICE_HOVER,
        lit && !ring && "motion-safe:scale-[1.04]",
        focus !== null && !lit && "opacity-30"
      )}
    >
      {ring ? null : (
        <defs>
          <pattern
            id={id}
            width={HATCH}
            height={HATCH}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width={HATCH} height={HATCH} fill={color} />
            <rect
              width={HATCH / 4}
              height={HATCH}
              fill="var(--card)"
              fillOpacity={0.2}
            />
          </pattern>
        </defs>
      )}
      <Sector
        {...props}
        fill={ring ? color : `url(#${id})`}
        fillOpacity={ring ? 0.45 : 1}
      />
    </g>
  )
}

// Module-stable, so a hover never hands the Pie a new prop.
const renderSlice = (props: PieSectorShapeProps): ReactElement => (
  <SliceShape {...props} ring={false} />
)
const renderRingSlice = (props: PieSectorShapeProps): ReactElement => (
  <SliceShape {...props} ring />
)

/** A dashed track just inside the slices, so the hole reads as a dial. */
function InnerTrack() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      className="text-border pointer-events-none absolute inset-0 size-full"
    >
      <circle
        cx={50}
        cy={50}
        r={50 * INNER - 3.5}
        fill="none"
        stroke="currentColor"
        strokeWidth={0.6}
        strokeDasharray="0.6 1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** The figure in the hole: the total at rest, the focused slice's share
 *  while one is pointed at. The table holds the same figures for readers. */
function CenterReadout({
  breakdown,
  focus,
  title,
  unit,
  compactTotal,
  center,
  compareLabel = "较上期",
}: {
  breakdown: Breakdown
  focus: Slice | null
  title: string
  unit: string
  /** demo 沿用 K 缩写；真数据给出完整数字，与表格合计一致。 */
  compactTotal: boolean
  /** 外部指定的中心读数（供应商档案覆盖用它显示「7% / 有资质」）。 */
  center?: { title: string; value: string; caption: string }
  compareLabel?: string
}) {
  const change = totalChangeOf(breakdown)
  if (center) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5 text-center"
      >
        <span className="text-muted-foreground max-w-36 truncate text-sm">{center.title}</span>
        <span className="text-3xl leading-none font-semibold tracking-tight tabular-nums">
          {center.value}
        </span>
        <span className="text-muted-foreground text-sm tabular-nums">{center.caption}</span>
      </div>
    )
  }
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5 text-center"
    >
      <span className="text-muted-foreground max-w-36 truncate text-sm">
        {focus ? focus.name : title}
      </span>
      <span className="text-3xl leading-none font-semibold tracking-tight tabular-nums">
        {focus
          ? formatShare(focus.share)
          : compactTotal
            ? formatCompact(breakdown.total)
            : formatCount(breakdown.total)}
      </span>
      <span className="text-muted-foreground text-sm tabular-nums">
        {focus ? (
          `${formatCount(focus.visitors)} ${unit}`
        ) : change === null ? (
          `${formatCount(breakdown.total)} ${unit}`
        ) : (
          <>
            <span
              className={cn(
                "font-medium",
                change >= 0 ? "text-success-foreground" : "text-destructive"
              )}
            >
              {formatSignedShare(change)}
            </span>{" "}
            {compareLabel}
          </>
        )}
      </span>
    </div>
  )
}

/** One scene's rings. Its slices morph on a range switch; a new scene
 *  mounts a new face. */
function DonutFace({
  breakdown,
  focus,
  onFocusChange,
  compare,
  label,
  sweep,
}: {
  breakdown: Breakdown
  focus: string | null
  onFocusChange: (key: string | null) => void
  compare: boolean
  label: string
  /** Only the first view sweeps in; a later one arrives by the zoom. */
  sweep: boolean
}) {
  // Off only for the frozen demo and reduced motion, which draw at rest.
  // Both hooks run every render: a short-circuit would skip one.
  const frozen = useFrozenDemo()
  const reduced = useReducedMotion()
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true))
    return () => cancelAnimationFrame(id)
  }, [])
  const animate = !frozen && !reduced && (sweep || mounted)
  const pointAt = useCallback(
    (_: unknown, index: number) =>
      onFocusChange(breakdown.slices[index]?.key ?? null),
    [breakdown, onFocusChange]
  )
  const leave = useCallback(() => onFocusChange(null), [onFocusChange])
  const showRing = compare && breakdown.totalBefore !== null
  // Pattern ids must be unique per face: two overlap while scenes swap.
  const patternId = `c27-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  // Built once per dataset, so a focus change restyles the slices through
  // the context and never re-renders the Pie.
  const chart = useMemo(
    () => (
      <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
        <Pie
          data={breakdown.slices}
          dataKey="visitors"
          nameKey="name"
          startAngle={90}
          endAngle={-270}
          innerRadius={RING.inner}
          outerRadius={RING.outer}
          paddingAngle={1}
          cornerRadius={4}
          // Seams in the card's own tone, so they read as gaps in both themes.
          stroke="var(--card)"
          strokeWidth={2}
          shape={renderSlice}
          onMouseEnter={pointAt}
          onMouseLeave={leave}
          {...SLICE_MOTION}
          isAnimationActive={animate}
        />
        {/* Mounted with the comparison, so the ring sweeps in on its own. */}
        {showRing ? (
          <Pie
            data={breakdown.slices}
            dataKey="previous"
            nameKey="name"
            startAngle={90}
            endAngle={-270}
            innerRadius={RING.previousInner}
            outerRadius={RING.previousOuter}
            paddingAngle={1}
            stroke="var(--card)"
            strokeWidth={1}
            shape={renderRingSlice}
            onMouseEnter={pointAt}
            onMouseLeave={leave}
            {...SLICE_MOTION}
            isAnimationActive={!frozen && !reduced}
          />
        ) : null}
      </PieChart>
    ),
    [breakdown, animate, showRing, pointAt, leave, frozen, reduced]
  )

  return (
    <SliceContext.Provider value={{ focus, patternId }}>
      <ChartContainer
        config={CONFIG}
        role="img"
        aria-label={label}
        initialDimension={INITIAL_SIZE}
        className="absolute inset-0 aspect-auto size-full"
      >
        {chart}
      </ChartContainer>
    </SliceContext.Provider>
  )
}

/** Memoised on its breakdown, built once per view, so a range switch morphs
 *  the slices and a hover only restyles them; a new scene zooms in. */
export const UsageDonut = memo(function UsageDonut({
  breakdown,
  scene,
  direction,
  focus,
  onFocusChange,
  compare,
  title,
  label,
  unit = "人次",
  compactTotal = true,
  center,
  compareLabel = "较上期",
}: {
  breakdown: Breakdown
  /** The view and drill in view; a new one swaps faces, never morphs. */
  scene: string
  direction: SceneDirection
  focus: string | null
  onFocusChange: (key: string | null) => void
  compare: boolean
  title: string
  label: string
  /** 中心读数的单位：demo 是「人次」，采购额是「万元」。 */
  unit?: string
  /** 真数据关掉 K 缩写，中心与表格合计同口径。 */
  compactTotal?: boolean
  /** 中心读数改由调用方给（不改动 total 与扇区数据）。 */
  center?: { title: string; value: string; caption: string }
  /** 计划模式把「较上期」换成「较实际」。 */
  compareLabel?: string
}) {
  const frozen = useFrozenDemo()
  const reduced = useReducedMotion()
  const [swept, setSwept] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setSwept(true))
    return () => cancelAnimationFrame(id)
  }, [])
  const travel = reduced ? 0 : direction
  const focused = breakdown.slices.find((slice) => slice.key === focus) ?? null

  return (
    // Out of flow, so the table sets the panels' height and the donut fills
    // whatever square that leaves.
    <div className="absolute inset-0 flex items-center justify-center p-(--frame-panel-py)">
      <div className="relative aspect-square h-full max-h-80 max-w-full">
        {/* Both rings overlap while they swap; the track and the figures
            stay put and change in place. */}
        <AnimatePresence initial={false} custom={travel}>
          <motion.div
            key={scene}
            custom={travel}
            variants={DONUT_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={sceneTransition(travel, frozen)}
            className="absolute inset-0"
          >
            <DonutFace
              breakdown={breakdown}
              focus={focus}
              onFocusChange={onFocusChange}
              compare={compare}
              label={label}
              sweep={!swept}
            />
          </motion.div>
        </AnimatePresence>
        <InnerTrack />
        <CenterReadout
          breakdown={breakdown}
          focus={focused}
          title={title}
          unit={unit}
          compactTotal={compactTotal}
          center={center}
          compareLabel={compareLabel}
        />
      </div>
    </div>
  )
})