import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { useReducedMotion } from "motion/react"
import {
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
  type CurveProps,
  type LineProps,
} from "recharts"

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"

import { type SeriesKey, type ViewState } from "./data"
import {
  formatDayMonth,
  formatMonthShort,
  formatUsdCompact,
  formatWeekday,
  niceTicks,
} from "./format"
import { createMorph, EASE_OUT, MorphContext, MorphCurve } from "./line-morph"
import { RevenueReadout } from "./revenue-readout"
import {
  compareOf,
  pointsOf,
  rowsOf,
  tickKeysOf,
  type PlotRow,
} from "./revenue-view"
import { chartConfig } from "./value-faces"

const EASE_OUT_CSS = `cubic-bezier(${EASE_OUT.join(", ")})`
/** One rhythm for every series, on the house curve: Recharts parses it at
 *  runtime, and its own "ease-out" keyword is an ease-in-out. */
const SERIES_MOTION = {
  animationDuration: 400,
  animationEasing: EASE_OUT_CSS as LineProps["animationEasing"],
  animationBegin: 0,
} as const
/** Reduced motion swaps a range with this crossfade instead of the morph. */
const RANGE_FADE = {
  duration: 150,
  easing: EASE_OUT_CSS,
} satisfies KeyframeAnimationOptions

// The right edge leaves room for the open bucket's ring.
const MARGIN = { top: 8, right: 6, bottom: 0, left: 0 }
/** Close to the plot's real size, so the first draw measures the lines at
 *  the length they settle at. */
const INITIAL_SIZE = { width: 820, height: 288 }
/** Hover is instant: the cursor and the active dots never transition. */
const CURSOR = { stroke: "var(--border)", strokeWidth: 1 }
const ACTIVE_DOT = { r: 4, strokeWidth: 2, stroke: "var(--card)" }

// Two Lines per series share every frame: closed buckets solid, the open
// bucket's segment dotted and ringed, so the joint holds through any morph.
const closedShape = (key: SeriesKey) => (props: CurveProps) => (
  <MorphCurve
    {...props}
    id={`${key}-closed`}
    points={props.points?.slice(0, -1)}
  />
)
const openShape = (key: SeriesKey) => (props: CurveProps) => (
  <MorphCurve
    {...props}
    id={`${key}-open`}
    points={props.points?.slice(-2)}
    ring
  />
)
// The baseline keeps its own dash, so it shows whole from the first frame
// while its points still glide.
const compareShape = (props: CurveProps) => (
  <MorphCurve {...props} id="compare" strokeDasharray="4 4" />
)

/** Back to front, so net revenue draws over its streams. */
const STREAMS = (
  [
    { key: "oneTime", width: 1.5 },
    { key: "subscriptions", width: 1.5 },
    { key: "net", width: 2 },
  ] as const satisfies readonly { key: SeriesKey; width: number }[]
).map((stream) => ({
  ...stream,
  closed: closedShape(stream.key),
  open: openShape(stream.key),
}))

/** Follows the preview's frozen flag, so a frozen demo draws at rest. */
function subscribeDemo(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-demo"],
  })
  return () => observer.disconnect()
}

function useFrozenDemo() {
  return useSyncExternalStore(
    subscribeDemo,
    () => document.documentElement.dataset.demo === "frozen",
    () => false
  )
}

/** A date label anchored inward at the plot's two ends, so neither clips. */
function DateTick({
  x,
  y,
  payload,
  firstKey,
  lastKey,
  format,
}: {
  x?: number
  y?: number
  payload?: { value: string }
  firstKey: string
  lastKey: string
  format: (key: string) => string
}) {
  if (x === undefined || y === undefined || !payload) return null
  const anchor =
    payload.value === lastKey
      ? "end"
      : payload.value === firstKey
        ? "start"
        : "middle"
  return (
    <text x={x} y={y} dy="0.71em" textAnchor={anchor}>
      {format(payload.value)}
    </text>
  )
}

const dayLabel = (key: string) => formatDayMonth(Date.parse(key))
const weekdayLabel = (key: string) => formatWeekday(Date.parse(key))
const monthLabel = (key: string) => formatMonthShort(Date.parse(key))

// Memoised, so the urgent render ahead of a deferred switch skips it.
export const RevenuePlot = memo(function RevenuePlot({
  view,
  revision,
  label,
}: {
  view: ViewState
  /** A new revision redraws every line, the way fresh data lands. */
  revision: number
  label: string
}) {
  const frozen = useFrozenDemo()
  const reduced = useReducedMotion()
  const [morph] = useState(createMorph)
  // A new range is a new count of buckets, so the morph carries the lines
  // across it; reduced motion lands them in place and crossfades.
  const plot = useRef<HTMLDivElement>(null)
  const lastRange = useRef(view.range)
  const newRange = lastRange.current !== view.range
  useLayoutEffect(() => {
    if (lastRange.current === view.range) return
    lastRange.current = view.range
    if (frozen) return
    if (!reduced) {
      morph.start()
      return
    }
    const layers = plot.current?.querySelectorAll(".recharts-line")
    for (const layer of layers ?? [])
      layer.animate([{ opacity: 0 }, { opacity: 1 }], RANGE_FADE)
  }, [view.range, frozen, reduced, morph])
  useEffect(() => () => morph.stop(), [morph])
  // Off for the frozen demo and a range swap, which the morph owns; "auto"
  // honours reduced motion.
  const motion = frozen || newRange ? false : "auto"
  const compare = compareOf(view)
  const points = pointsOf(view.range, compare)
  const rows = useMemo(() => rowsOf(points, view.mode), [points, view.mode])
  const drawn: Record<SeriesKey, boolean> = {
    net: view.shown.includes("net"),
    subscriptions: view.shown.includes("subscriptions"),
    oneTime: view.shown.includes("oneTime"),
    // The baseline is net revenue's, so it draws only beside it.
    compare: view.shown.includes("compare") && view.shown.includes("net"),
  }
  const keys = (Object.keys(drawn) as SeriesKey[]).filter((key) => drawn[key])
  const yTicks = niceTicks(
    Math.max(...rows.flatMap((row) => keys.map((key) => row[key])))
  )
  // The value axis fits its longest label plus the tick size Recharts keeps
  // even with tick lines off, so no label clips.
  const axisWidth =
    Math.max(...yTicks.map((tick) => formatUsdCompact(tick).length)) * 7 + 16
  const tickKeys = tickKeysOf(points, view.range)
  const lastKey = rows[rows.length - 1].key
  const format =
    points[0].unit === "month"
      ? monthLabel
      : view.range === "7d"
        ? weekdayLabel
        : dayLabel

  return (
    // A click focuses Recharts' layer group; only keyboard focus rings.
    <ChartContainer
      ref={plot}
      config={chartConfig}
      role="group"
      aria-label={label}
      initialDimension={INITIAL_SIZE}
      className="has-[:focus-visible]:ring-ring/50 ring-offset-card aspect-auto h-72 w-full min-w-0 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-offset-2 [&_[class*=recharts-zIndex-layer]]:outline-hidden"
    >
      <MorphContext.Provider value={morph}>
        <LineChart accessibilityLayer data={rows} margin={MARGIN}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="key"
            ticks={tickKeys}
            // The ticks are picked to fit, so no label is measured for overlap.
            interval={0}
            tick={
              <DateTick
                firstKey={rows[0].key}
                lastKey={lastKey}
                format={(key) =>
                  key === lastKey && points[0].unit === "day"
                    ? "Today"
                    : format(key)
                }
              />
            }
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            height={30}
          />
          <YAxis
            domain={[0, yTicks[yTicks.length - 1]]}
            ticks={yTicks}
            interval={0}
            tickFormatter={(value: number) => formatUsdCompact(value)}
            tickLine={false}
            axisLine={false}
            tickMargin={4}
            width={axisWidth}
          />
          <ChartTooltip
            cursor={CURSOR}
            isAnimationActive={false}
            // One readout for the bucket, however many lines are under it.
            payloadUniqBy={() => "bucket"}
            content={
              <ChartTooltipContent
                hideLabel
                hideIndicator
                className="w-64"
                formatter={(_value, _name, item) => (
                  <RevenueReadout
                    point={(item.payload as PlotRow).point}
                    mode={view.mode}
                    compare={compare}
                    shown={view.shown}
                  />
                )}
              />
            }
          />
          {/* Hidden, not unmounted: a series switched back on draws in. */}
          <Line
            key={`compare-${revision}`}
            dataKey="compare"
            type="monotone"
            stroke="var(--color-compare)"
            strokeOpacity={0.8}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            shape={compareShape}
            dot={false}
            activeDot={{ ...ACTIVE_DOT, r: 3 }}
            hide={!drawn.compare}
            {...SERIES_MOTION}
            isAnimationActive={motion}
          />
          {STREAMS.flatMap(({ key, width, closed, open }) => [
            <Line
              key={`${key}-closed-${revision}`}
              dataKey={key}
              type="monotone"
              stroke={`var(--color-${key})`}
              strokeWidth={width}
              shape={closed}
              dot={false}
              activeDot={ACTIVE_DOT}
              hide={!drawn[key]}
              {...SERIES_MOTION}
              isAnimationActive={motion}
            />,
            <Line
              key={`${key}-open-${revision}`}
              dataKey={key}
              type="monotone"
              stroke={`var(--color-${key})`}
              strokeWidth={width}
              // Round dots, so the open segment never reads as the dashed
              // baseline.
              strokeDasharray="0.5 4"
              strokeLinecap="round"
              shape={open}
              dot={false}
              activeDot={false}
              hide={!drawn[key]}
              {...SERIES_MOTION}
              isAnimationActive={motion}
            />,
          ])}
        </LineChart>
      </MorphContext.Provider>
    </ChartContainer>
  )
})