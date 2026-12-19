"use client"

import { memo, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react"
import { cn } from "cn"
import {
  animate,
  motion,
  motionValue,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "motion/react"

import {
  BUDGETS,
  CATEGORY_COLORS,
  CATEGORY_KEYS,
  type CategoryKey,
} from "./data"
import { useFrozenDemo } from "./demo-state"
import { formatShare, formatUsd, formatUse } from "./format"
import { GROW, MORPH, TURN } from "./scene-motion"
import { headroomOf, statusOf, type Row, type Spend } from "./spend"
import { HeadroomText, STATUS_TEXT } from "./value-faces"

// The rose in a 400 unit square: the hole, the budget ring a wedge reaches
// at 100% use, and the cap past it.
const CENTER = 200
const HOLE = 80
const BUDGET_RING = 150
const USE_CAP = 1.2
/** The gap between wedges, in degrees, and the round on their corners. */
const GAP = 1.4
const CORNER = 5
/** The overspend band starts just past the ring, so the break reads. */
const BREAK = 3
/** How far an open wedge steps out along its own middle. */
const STEP_OUT = 7
/** About how long a turn takes to settle. */
const TURN_MS = 500

const radiusOf = (use: number) =>
  HOLE + (BUDGET_RING - HOLE) * Math.min(Math.max(use, 0), USE_CAP)
const OUTERMOST = radiusOf(USE_CAP)

/** Each category's wedge, clockwise from the top: its angle is its share of
 *  the budget, which every range scales alike, so wedges never turn. */
const wedgesOf = (keys: string[], budgets: Record<string, number>) => {
  const total = keys.reduce((sum, key) => sum + (budgets[key] ?? 0), 0)
  let at = -90
  return keys.map((key) => {
    const span = total > 0 ? ((budgets[key] ?? 0) / total) * 360 : 0
    const wedge = {
      key,
      start: at + GAP / 2,
      end: at + span - GAP / 2,
      mid: at + span / 2,
    }
    at += span
    return wedge
  })
}
const DEFAULT_WEDGES = wedgesOf(CATEGORY_KEYS, BUDGETS)
type Wedge = (typeof DEFAULT_WEDGES)[number]

const toRad = (angle: number) => (angle * Math.PI) / 180
const pointAt = (angle: number, radius: number) =>
  `${(CENTER + radius * Math.cos(toRad(angle))).toFixed(2)} ${(CENTER + radius * Math.sin(toRad(angle))).toFixed(2)}`

/** A ring segment between two angles and two radii, its corners softened
 *  inside both its depth and its span; empty when it has no depth. */
function roundedPath(start: number, end: number, inner: number, outer: number) {
  const depth = outer - inner
  if (depth < 0.5) return ""
  const half = Math.sin(toRad(end - start) / 2)
  const co = Math.min(CORNER, depth / 2, (outer * half) / (1 + half))
  const ci = Math.min(
    CORNER,
    depth / 2,
    half < 1 ? (inner * half) / (1 - half) : CORNER
  )
  const to = (Math.asin(co / (outer - co)) * 180) / Math.PI
  const ti = (Math.asin(ci / (inner + ci)) * 180) / Math.PI
  const edgeOut = Math.sqrt((outer - co) ** 2 - co ** 2)
  const edgeIn = Math.sqrt((inner + ci) ** 2 - ci ** 2)
  const large = end - start - 2 * to > 180 ? 1 : 0
  return [
    `M ${pointAt(start, edgeIn)}`,
    `L ${pointAt(start, edgeOut)}`,
    `A ${co} ${co} 0 0 1 ${pointAt(start + to, outer)}`,
    `A ${outer} ${outer} 0 ${large} 1 ${pointAt(end - to, outer)}`,
    `A ${co} ${co} 0 0 1 ${pointAt(end, edgeOut)}`,
    `L ${pointAt(end, edgeIn)}`,
    `A ${ci} ${ci} 0 0 1 ${pointAt(end - ti, inner)}`,
    `A ${inner} ${inner} 0 ${large} 0 ${pointAt(start + ti, inner)}`,
    `A ${ci} ${ci} 0 0 1 ${pointAt(start, edgeIn)}`,
    "Z",
  ].join(" ")
}

const arcPath = (start: number, end: number, radius: number) =>
  `M ${pointAt(start, radius)} A ${radius} ${radius} 0 ${end - start > 180 ? 1 : 0} 1 ${pointAt(end, radius)}`

/** Lifts and quiets on hover, steps out when open: small and quick, as it
 *  runs tens of times a session; reduced motion keeps only the fade. */
const WEDGE_MOTION =
  "transition-[translate,scale,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-opacity"

/** Runs once the page is idle, so a busy mount never eats the start of an
 *  entrance; a frame later where idle callbacks are missing. */
function whenIdle(run: () => void) {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(run, { timeout: 600 })
    return () => cancelIdleCallback(id)
  }
  const id = requestAnimationFrame(run)
  return () => cancelAnimationFrame(id)
}

/** One wedge's length, eased to each new use; the first view grows it out
 *  of the hole a beat behind the wedge before it. */
function useWedgeRadius(
  radius: MotionValue<number>,
  use: number,
  order: number
) {
  const frozen = useFrozenDemo()
  const reduced = useReducedMotion()
  const grown = useRef(false)
  useEffect(() => {
    const target = radiusOf(use)
    if (frozen || reduced) {
      // An instant animation, not jump(): a jump here on mount was lost when
      // the wedge re-rendered before the next frame, so under reduced motion
      // every wedge stayed empty. The animation sets it inside that frame.
      const controls = animate(radius, target, { duration: 0 })
      grown.current = true
      return () => controls.stop()
    }
    if (grown.current) {
      const controls = animate(radius, target, MORPH)
      return () => controls.stop()
    }
    let controls: ReturnType<typeof animate> | undefined
    const cancel = whenIdle(() => {
      grown.current = true
      controls = animate(radius, target, {
        ...GROW,
        delay: order * GROW.stagger,
      })
    })
    return () => {
      cancel()
      controls?.stop()
    }
  }, [use, order, frozen, reduced, radius])
}

function RoseWedge({
  ids,
  wedge,
  order,
  radius,
  row,
  open,
  lit,
  lifted,
  onPoint,
  onPick,
}: {
  /** The rose's own gradient, pattern and clip ids. */
  ids: { prefix: string }
  wedge: Wedge
  order: number
  /** The wedge's length, shared with its use figure. */
  radius: MotionValue<number>
  row: Row
  /** Its category is open: it steps out toward the panel. */
  open: boolean
  lit: boolean
  lifted: boolean
  onPoint: (key: string | null) => void
  onPick: (key: CategoryKey) => void
}) {
  const use = row.use ?? 0
  const status = statusOf(use)
  useWedgeRadius(radius, use, order)
  const within = useTransform(radius, (r) =>
    roundedPath(wedge.start, wedge.end, HOLE, Math.min(r, BUDGET_RING))
  )
  const over = useTransform(radius, (r) =>
    roundedPath(wedge.start, wedge.end, BUDGET_RING + BREAK, r)
  )
  const cap = useTransform(radius, (r) =>
    arcPath(wedge.start + 1.5, wedge.end - 1.5, r + 5)
  )
  const step = open
    ? `${(Math.cos(toRad(wedge.mid)) * STEP_OUT).toFixed(2)}px ${(Math.sin(toRad(wedge.mid)) * STEP_OUT).toFixed(2)}px`
    : "0px 0px"

  return (
    <g
      onPointerEnter={() => onPoint(row.key)}
      onPointerLeave={() => onPoint(null)}
      onClick={() => onPick(wedge.key)}
      style={{ transformOrigin: `${CENTER}px ${CENTER}px`, translate: step }}
      className={cn(
        "cursor-pointer",
        WEDGE_MOTION,
        lifted && "motion-safe:scale-[1.03]",
        !lit && "opacity-35"
      )}
    >
      {/* The budget left to spend, as a soft solid track. */}
      <path
        d={roundedPath(wedge.start, wedge.end, HOLE, BUDGET_RING)}
        fill="var(--color-muted)"
        fillOpacity={0.7}
      />
      <motion.path d={within} fill={`url(#${ids.prefix}-tone-${wedge.key})`} />
      {/* Spend past the budget breaks the ring as a striped band. */}
      <motion.path d={over} fill={`url(#${ids.prefix}-over)`} />
      {status === "risk" ? (
        <motion.path
          d={cap}
          fill="none"
          stroke="var(--color-warning)"
          strokeWidth={3}
          strokeLinecap="round"
        />
      ) : null}
    </g>
  )
}

/** The rose's fills: a tone per wedge that deepens toward its tip, and the
 *  stripe of overspend. */
function RoseDefs({ prefix, wedges, colorOf }: { prefix: string; wedges: Wedge[]; colorOf: (key: string) => string }) {
  return (
    <defs>
      {DEFAULT_WEDGES.map((wedge) => {
        const color = colorOf(wedge.key)
        return (
          <radialGradient
            key={wedge.key}
            id={`${prefix}-tone-${wedge.key}`}
            gradientUnits="userSpaceOnUse"
            cx={CENTER}
            cy={CENTER}
            r={OUTERMOST}
          >
            <stop
              offset={HOLE / OUTERMOST}
              style={{ stopColor: color, stopOpacity: 0.5 }}
            />
            <stop
              offset={BUDGET_RING / OUTERMOST}
              style={{ stopColor: color, stopOpacity: 0.92 }}
            />
          </radialGradient>
        )
      })}
      <pattern
        id={`${prefix}-over`}
        width={6}
        height={6}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width={6} height={6} fill="var(--color-destructive)" />
        <rect width={2.5} height={6} fill="var(--card)" fillOpacity={0.3} />
      </pattern>
    </defs>
  )
}

/** A wedge's use outside the budget ring, or past a tip that breaks it,
 *  kept upright as the rose turns; moved in container units, on the GPU. */
function UseLabel({
  wedge,
  use,
  open,
  lit,
  radius,
  turn,
}: {
  wedge: Wedge
  use: number
  open: boolean
  lit: boolean
  radius: MotionValue<number>
  turn: MotionValue<number>
}) {
  const rad = toRad(wedge.mid)
  const transform = useTransform(() => {
    const t = turn.get()
    // A figure is wider than tall, so it keeps more room beside a tip.
    const across = Math.abs(Math.cos(rad + toRad(t)))
    const reach =
      Math.max(radius.get(), BUDGET_RING) +
      (open ? STEP_OUT : 0) +
      12 +
      across * 14
    // 400 units span 100cqw, so a unit is a quarter of one.
    return `translate(${((Math.cos(rad) * reach) / 4).toFixed(2)}cqw, ${((Math.sin(rad) * reach) / 4).toFixed(2)}cqw) translate(-50%, -50%) rotate(${-t}deg)`
  })
  const status = statusOf(use)
  return (
    <motion.span
      aria-hidden="true"
      style={{ transform }}
      className={cn(
        "absolute top-1/2 left-1/2 text-xs font-medium tabular-nums @max-sm/c54:hidden transition-opacity duration-200",
        lit && status ? STATUS_TEXT[status] : "text-muted-foreground",
        !lit && "opacity-35"
      )}
    >
      {formatUse(use)}
    </motion.span>
  )
}

/** A use, as a whole percent, easing to each new value with the wedges. */
function CountTo({ value }: { value: number }) {
  const frozen = useFrozenDemo()
  const reduced = useReducedMotion()
  const shown = useMotionValue(value)
  const text = useTransform(shown, (v) => String(Math.round(v * 100)))
  useEffect(() => {
    if (frozen || reduced) {
      shown.jump(value)
      return
    }
    const controls = animate(shown, value, MORPH)
    return () => controls.stop()
  }, [value, frozen, reduced, shown])
  return <motion.span>{text}</motion.span>
}

/** A figure with its unit set small and quiet: "88" and "%", "$14.6" and
 *  "K", so the number carries the weight. */
function Figure({
  children,
  unit,
  tone,
}: {
  children: ReactNode
  unit: string
  tone?: string
}) {
  return (
    <span className="flex items-baseline justify-center leading-none">
      <span
        className={cn(
          "text-4xl font-semibold tracking-tighter tabular-nums @max-md/c54:text-2xl",
          tone
        )}
      >
        {children}
      </span>
      <span className="text-muted-foreground ms-0.5 text-lg font-medium @max-md/c54:text-sm">
        {unit}
      </span>
    </span>
  )
}

/** "$14.6K" as its number and its scale letter. */
const splitUsd = (value: number) => {
  const text = formatUsd(value)
  const scale = text.at(-1) ?? ""
  return /[KMB]/.test(scale) ? [text.slice(0, -1), scale] : [text, ""]
}

/** The hole reads the pointed row at once, else eases to the open category
 *  or the whole spend; categories by budget use, services by cost. */
function CenterReadout({
  spend,
  spot,
  open,
}: {
  spend: Spend
  spot: Row | null
  open: Row | null
}) {
  const row = spot ?? open
  const service = row !== null && row.use === null
  const use = row ? (row.use ?? 0) : spend.total / spend.budget
  const [cost, scale] = splitUsd(row?.cost ?? 0)
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"
    >
      <span className="text-muted-foreground max-w-28 truncate text-xs font-medium @max-md/c54:max-w-20">
        {row?.label ?? "预算使用"}
      </span>
      <span className="mt-2 mb-2.5 @max-md/c54:my-1">
        {service ? (
          <Figure unit={scale}>{cost}</Figure>
        ) : (
          <Figure
            unit="%"
            tone={statusOf(use) === "over" ? STATUS_TEXT.over : undefined}
          >
            {spot ? Math.round(use * 100) : <CountTo value={use} />}
          </Figure>
        )}
      </span>
      {/* A hairline sets the context apart from the figure. */}
      <span className="bg-border mb-2 h-px w-8 @max-md/c54:hidden" />
      <span className="text-muted-foreground max-w-28 truncate text-xs tabular-nums @max-md/c54:max-w-20">
        {service ? (
          `${formatShare(row.share)} share`
        ) : (
          <HeadroomText
            headroom={row ? headroomOf(row) : spend.budget - spend.total}
          />
        )}
      </span>
    </div>
  )
}

/** Budget rose: a wedge per category, as wide as its share of the budget
 *  and as long as the share it has spent, against a dashed budget ring. */
export const BudgetRose = memo(function BudgetRose({
  spend,
  focus,
  onFocusChange,
  spot,
  onSpotChange,
  pointTo,
  label,
  budgets,
  categories,
  colors,
}: {
  spend: Spend
  focus: CategoryKey | null
  onFocusChange: (focus: CategoryKey | null) => void
  spot: string | null
  onSpotChange: (key: string | null) => void
  /** Where an open wedge points: at its panel, beside or below the rose. */
  pointTo: 0 | 90
  label: string
  budgets?: Record<string, number>
  categories?: string[]
  colors?: Record<string, string>
}) {
  const frozen = useFrozenDemo()
  const reduced = useReducedMotion()
  // Gradient and pattern ids must be unique per rose on the page.
  const prefix = `c54-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const wedges = useMemo<Wedge[]>(() => budgets && categories ? wedgesOf(categories, budgets) : DEFAULT_WEDGES, [budgets, categories])
  const colorOf = (key: string) => colors?.[key] ?? CATEGORY_COLORS[key] ?? "var(--color-zinc-500)"
  // The rose turns as one, so the open wedge points at its panel; labels
  // turn back so they stay upright.
  const turn = useMotionValue(0)
  const rotate = useTransform(turn, (t) => `rotate(${t}deg)`)
  // One length per wedge, read by both the wedge and its use figure.
  const [radii] = useState(
    () => new Map(DEFAULT_WEDGES.map((wedge) => [wedge.key, motionValue(HOLE)]))
  )
  useEffect(() => {
    const wedge = DEFAULT_WEDGES.find((item) => item.key === focus)
    const goal = wedge ? pointTo - wedge.mid : 0
    // The shortest way round from wherever the rose is now.
    const from = turn.get()
    const to = from + ((((goal - from) % 360) + 540) % 360) - 180
    if (frozen || reduced) {
      turn.jump(to)
      return
    }
    const controls = animate(turn, to, TURN)
    return () => controls.stop()
  }, [focus, pointTo, frozen, reduced, turn])

  const rows = new Map(
    [...spend.categories, ...spend.services].map((row) => [row.key, row])
  )
  const spotRow = spot ? (rows.get(spot) ?? null) : null
  const open = focus ? (rows.get(focus) ?? null) : null
  // A pointed service lights its own category.
  const pointed = spotRow?.category ?? null
  const litOf = (key: CategoryKey) =>
    pointed !== null ? pointed === key : focus === null || focus === key
  // A turn sweeps wedges under a resting pointer; until it settles, only
  // leaving counts, so the open wedge keeps the hole.
  const settles = useRef(0)
  const point = (key: string | null) => {
    if (key === null || performance.now() > settles.current) onSpotChange(key)
  }
  const pick = (key: CategoryKey) => {
    settles.current = performance.now() + TURN_MS
    onSpotChange(null)
    onFocusChange(focus === key ? null : key)
  }

  return (
    // Out of flow, so the panel beside it sets the height and the rose fills
    // whatever square that leaves.
    <div className="absolute inset-0 flex items-center justify-center p-(--frame-panel-py)">
      <div className="relative aspect-square h-full max-w-full">
        <motion.div
          style={{ transform: rotate }}
          className="@container absolute inset-0"
        >
          <svg
            viewBox="0 0 400 400"
            role="img"
            aria-label={label}
            className="size-full overflow-visible"
          >
            <RoseDefs prefix={prefix} wedges={wedges} colorOf={colorOf} />
            {/* A hairline face around the center figures. */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={HOLE - 7}
              fill="none"
              stroke="var(--color-border)"
              strokeOpacity={0.6}
              strokeWidth={1}
            />
            {DEFAULT_WEDGES.map((wedge, order) => {
              const row = rows.get(wedge.key)
              const radius = radii.get(wedge.key)
              if (!row || !radius) return null
              return (
                <RoseWedge
                  key={wedge.key}
                  ids={{ prefix }}
                  wedge={wedge}
                  order={order}
                  radius={radius}
                  row={row}
                  open={focus === wedge.key}
                  lit={litOf(wedge.key)}
                  lifted={spotRow?.key === wedge.key && focus !== wedge.key}
                  onPoint={point}
                  onPick={pick}
                />
              )
            })}
            {/* Drawn over the wedges, so the line each one crosses reads. */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={BUDGET_RING}
              fill="none"
              stroke="var(--color-foreground)"
              strokeOpacity={0.18}
              strokeWidth={1}
              strokeDasharray="2.5 3.5"
              className="pointer-events-none"
            />
          </svg>
          {DEFAULT_WEDGES.map((wedge) => {
            const radius = radii.get(wedge.key)
            return radius ? (
              <UseLabel
                key={wedge.key}
                wedge={wedge}
                use={rows.get(wedge.key)?.use ?? 0}
                open={focus === wedge.key}
                lit={litOf(wedge.key)}
                radius={radius}
                turn={turn}
              />
            ) : null
          })}
        </motion.div>
        <CenterReadout spend={spend} spot={spotRow} open={open} />
      </div>
    </div>
  )
})