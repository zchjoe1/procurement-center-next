"use client"

/**
 * Monthly revenue as 3D prisms on a floor slab: a front face, a side face
 * skewed up by --depth and a cap riding the top edge. Heights morph through
 * scaleY and translateY only, so the faces never re-layout between views.
 */
import {
  useId,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import { cn } from "cn"

import { toggleVariants } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import {
  TOTAL_COLOR,
  type ChartMode,
  type ChartSource,
  type PlanFilter,
  type ViewState,
  type ChartMonth,
} from "./data"
import {
  DEMO_SOURCE,
  formatAxis,
  formatMoney,
  formatMonth,
  formatPercent,
  priorOf,
  type MonthPoint,
} from "./model"
import { PlanSwatch } from "./value-faces"

const PRISM_STYLE = `
@keyframes c9-rise { from { transform: translateY(0) scaleY(0); } }
@keyframes c9-lift { from { transform: translateY(100%); } }
[data-c9-rise] { animation: c9-rise 700ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
[data-c9-lift] { animation: c9-lift 700ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
@media (prefers-reduced-motion: reduce) {
  [data-c9-rise], [data-c9-lift] { animation: none; }
}
`

const KEY_ITEM = "text-muted-foreground pointer-events-none"

const MORPH =
  "transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"

type Finish = "solid" | "pace"

/** Visual pitch of the estimate hatch, in px, whatever the slice height. */
const HATCH_PX = 6

const FACES: Record<Finish, { front: string; side: string; cap: string }> = {
  solid: {
    front: "bg-linear-to-t from-(--layer) to-(--layer)/65",
    side: "bg-linear-to-t from-(--layer-shade) to-(--layer-shade)/65",
    cap: "bg-(--cap)",
  },
  pace: {
    front: "bg-(--layer)/8",
    side: "bg-(--layer)/16",
    cap: "bg-(--cap)/14",
  },
}

/** A slice of the column; `from` and `size` are shares of the plot height. */
interface PrismLayer {
  id: string
  color: string
  from: number
  size: number
}

function layerStyle(layer: PrismLayer, delay: number) {
  return {
    "--layer": layer.color,
    "--layer-shade": `color-mix(in oklab, ${layer.color} 72%, black)`,
    animationDelay: `${delay}ms`,
    transform: `translateY(${-layer.from * 100}%) scaleY(${layer.size})`,
  } as CSSProperties
}

/** Diagonal hatch for the estimate. The tile is pre-stretched by 1/scaleY,
 *  so once the face is scaled the stripes land square at HATCH_PX. */
function hatchStyle(layer: PrismLayer) {
  const stripe = `color-mix(in oklab, ${layer.color} 40%, transparent)`
  return {
    backgroundImage: `linear-gradient(to bottom right, transparent 42%, ${stripe} 42% 58%, transparent 58%)`,
    backgroundSize: `${HATCH_PX}px ${HATCH_PX / Math.max(layer.size, 0.001)}px`,
  }
}

function Prism({
  layers,
  cap,
  finish,
  delay,
  children,
}: {
  layers: PrismLayer[]
  cap: string
  finish: Finish
  delay: number
  children?: ReactNode
}) {
  const faces = FACES[finish]
  const top = Math.max(...layers.map((layer) => layer.from + layer.size))
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      {layers.map((layer) => (
        <span
          key={layer.id}
          data-c9-rise=""
          className={cn("absolute inset-0 origin-bottom", MORPH, faces.front)}
          style={{
            ...layerStyle(layer, delay),
            ...(finish === "pace" ? hatchStyle(layer) : null),
          }}
        />
      ))}
      <span className="absolute inset-y-0 left-full w-(--depth) origin-bottom-left -skew-y-45">
        {layers.map((layer) => (
          <span
            key={layer.id}
            data-c9-rise=""
            className={cn("absolute inset-0 origin-bottom", MORPH, faces.side)}
            style={layerStyle(layer, delay)}
          />
        ))}
      </span>
      <span
        data-c9-lift=""
        className={cn("absolute inset-0", MORPH)}
        style={
          {
            "--cap":
              finish === "pace"
                ? cap
                : `color-mix(in oklab, ${cap} 35%, var(--background))`,
            animationDelay: `${delay}ms`,
            transform: `translateY(${(1 - top) * 100}%)`,
          } as CSSProperties
        }
      >
        <span
          className={cn(
            "absolute bottom-full left-0 h-(--depth) w-full origin-bottom -skew-x-45",
            faces.cap
          )}
        />
        {children}
      </span>
    </span>
  )
}

/** Plan slices bottom up in `source.plans` order. Total folds them into the first
 *  slice, so every slice keeps its key and morphs between the two views. */
function layersOf(
  point: MonthPoint,
  max: number,
  mode: ChartMode,
  source: ChartSource
) {
  let from = 0
  return source.plans.map((plan, index): PrismLayer => {
    if (mode === "total") {
      const size = index === 0 ? point.value / max : 0
      return { id: plan.id, color: TOTAL_COLOR, from: 0, size }
    }
    const size = point.parts[index] / max
    const layer = { id: plan.id, color: plan.color, from, size }
    from += size
    return layer
  })
}

/** The cap takes the hue of the highest slice that is not empty. */
function capOf(point: MonthPoint, mode: ChartMode, source: ChartSource) {
  if (mode === "total") return TOTAL_COLOR
  const filled = source.plans.filter((_, index) => point.parts[index] > 0)
  return (filled[filled.length - 1] ?? source.plans[0]).color
}

function columnLabel(point: MonthPoint, source: ChartSource) {
  const zh = source.locale === "zh"
  const month = formatMonth(point.month, source)
  const before = priorOf(point.month, source)
  if (zh) {
    const yearMode = source.granularity === "year"
    const change =
      point.yoy === undefined
        ? point.growth === undefined || !before
          ? yearMode ? "首个年份" : "首个月份"
          : `较${formatMonth(before, source)} ${formatPercent(point.growth, true)}`
        : `${yearMode ? "较上年" : "较去年同月"} ${formatPercent(point.yoy, true)}`
    return `${month}：${formatMoney(point.value, source)}，${change}`
  }
  const change =
    point.growth === undefined || !before
      ? "earliest month shown"
      : `${point.growth >= 0 ? "up" : "down"} ${formatPercent(point.growth)} on ${formatMonth(before)}`
  if (point.forecast === undefined) {
    return `${month}: ${formatMoney(point.value)}, ${change}`
  }
  return `${month} to date: ${formatMoney(point.value)}, forecast ${formatMoney(point.forecast)}, ${change}`
}

function ValueLabel({
  point,
  estimate,
  lit,
  source = DEMO_SOURCE,
}: {
  point: MonthPoint
  estimate: boolean
  lit: boolean
  source?: ChartSource
}) {
  return (
    <span
      className={cn(
        // 以柱中心定位并给一个能容下「80,000万」的最小宽度：柱在 390 下
        // 只有 37px，按柱宽会溢出被外层 overflow-clip 裁成「63,03…」。
        // 固定宽度 + 居中后，数字不依赖柱宽，plot（390 下 265px）足够容纳。
        "absolute bottom-[calc(100%+var(--depth)+--spacing(1))] left-1/2 w-14 -translate-x-1/2 text-center text-xs font-medium whitespace-nowrap text-foreground tabular-nums",
        !lit && "hidden @[41rem]:block"
      )}
    >
      {formatMoney(
        estimate ? (point.forecast ?? point.value) : point.value,
        source
      )}
      {estimate ? (
        <span className="font-normal text-muted-foreground">
          {source.locale === "zh" ? " 预计" : " est."}
        </span>
      ) : null}
    </span>
  )
}

const planIdOf = (value: string | undefined, source: ChartSource) =>
  source.plans.find((plan) => plan.id === value)?.id

// The key is centred under the bars, so it is placed by its own width. A
// slow device paints before its last plan has arrived, and the first ones
// then stepped left as the rest landed (142px at 20x CPU). It shows once
// its last node, the marker that ends it, is in the document.
const KEY_AWAIT_WHOLE = "[&:not(:has(>[data-key-end]))]:invisible"
/** The marker KEY_AWAIT_WHOLE waits for. Not rendered, so it takes no cell. */
const KEY_END = <span data-key-end hidden />

export function PrismChart({
  series,
  scale,
  view,
  filter,
  selected,
  hovered,
  onSelect,
  onHover,
  onFilter,
  source = DEMO_SOURCE,
}: {
  series: MonthPoint[]
  scale: { max: number; ticks: number[] }
  view: ViewState
  filter: PlanFilter
  selected: ChartMonth
  hovered: ChartMonth | null
  onSelect: (month: ChartMonth) => void
  onHover: (month: ChartMonth | null) => void
  onFilter: (filter: PlanFilter) => void
  source?: ChartSource
}) {
  const zh = source.locale === "zh"
  const groupId = useId()
  const mode: ChartMode = view.mode
  const months = series.map((point) => point.month)
  const pct = (value: number) => `${(value / scale.max) * 100}%`
  const ghost =
    mode === "total"
      ? TOTAL_COLOR
      : (source.plans.find((plan) => plan.id === filter)?.color ??
        "var(--foreground)")

  function select(index: number) {
    if (!months.length) return
    const month = months[Math.max(0, Math.min(months.length - 1, index))]
    onSelect(month)
    document
      .getElementById(`${groupId}-${month}`)
      ?.focus({ preventScroll: true })
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    const index = months.indexOf(selected)
    const steps: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      Home: 0,
      End: months.length - 1,
    }
    if (event.key in steps) {
      event.preventDefault()
      select(steps[event.key])
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <style>{PRISM_STYLE}</style>
      <div className="relative flex h-72 min-w-0 [--depth:--spacing(2.5)] [--prism-w:--spacing(14)] @[41rem]:h-88 @[41rem]:[--depth:--spacing(3.5)] @[41rem]:[--prism-w:--spacing(20)]">
        {/* Y axis: ticks share the plot's top-10 / bottom-10 insets. */}
        <div aria-hidden="true" className="relative w-11 shrink-0">
          <div className="absolute inset-x-0 top-10 bottom-10">
            {scale.ticks.map((tick) => (
              <span
                key={tick}
                className="absolute right-3 translate-y-1/2 text-xs text-muted-foreground tabular-nums"
                style={{ bottom: pct(tick) }}
              >
                {formatMoney(tick, source, true)}
              </span>
            ))}
          </div>
        </div>

        {/* Clip, not hidden: the caps ride full-height wrappers translated
            below the floor, and a scroll container would let focus scroll them. */}
        <div className="relative min-w-0 flex-1 overflow-clip">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-10 bottom-10"
          >
            {view.gridlines
              ? scale.ticks
                  .slice(1)
                  .map((tick) => (
                    <span
                      key={tick}
                      className="absolute inset-x-0 border-t border-border/60"
                      style={{ bottom: pct(tick) }}
                    />
                  ))
              : null}
          </div>

          {/* Floor slab: its cap is the ground the prisms stand on. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-(--depth) bottom-8 left-0 h-2"
          >
            <div className="absolute inset-0 bg-border" />
            <div className="absolute bottom-full left-0 h-(--depth) w-full origin-bottom -skew-x-45 bg-muted" />
            <div className="absolute inset-y-0 left-full w-(--depth) origin-bottom-left -skew-y-45 bg-input" />
          </div>

          <div
            role="radiogroup"
            aria-label={zh ? (source.granularity === "year" ? "按年采购额" : "按月采购额") : "Revenue by month"}
            onKeyDown={handleKeys}
            onPointerLeave={() => onHover(null)}
            // A grid with one track a month, not a flex row. The block
            // shares the row between the columns that are there, so on a
            // slow device, where the months arrive a few at a time, each
            // one drawn was wide at first and stepped left as the next
            // landed (up to 0.04 of layout shift at 8x CPU). A track is
            // there before its column is; at rest the two lay out alike.
            className="relative grid h-full min-w-0 gap-2 @lg:gap-4"
            style={{
              gridTemplateColumns: `repeat(${Math.max(series.length, 1)}, minmax(0, 1fr))`,
            }}
          >
            {series.map((point, index) => {
              const isSelected = point.month === selected
              const lit = isSelected || point.month === hovered
              const delay = index * 70
              const estimate = view.forecast && point.forecast !== undefined
              return (
                <button
                  key={point.month}
                  id={`${groupId}-${point.month}`}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={columnLabel(point, source)}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => onSelect(point.month)}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") onHover(point.month)
                  }}
                  className="group/month flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center pt-10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                >
                  <span className="relative w-full max-w-[calc(var(--prism-w)+var(--depth))] flex-1 pr-(--depth)">
                    <span
                      className={cn(
                        "relative block h-full transition-opacity duration-200 motion-reduce:transition-none",
                        lit ? "opacity-100" : "opacity-45"
                      )}
                    >
                      <Prism
                        layers={layersOf(point, scale.max, mode, source)}
                        cap={capOf(point, mode, source)}
                        finish="solid"
                        delay={delay}
                      >
                        {view.values && !estimate ? (
                          <ValueLabel
                            point={point}
                            estimate={false}
                            lit={lit}
                            source={source}
                          />
                        ) : null}
                      </Prism>
                      {/* The estimate sits on the booked stack, so its glass
                          shows the booked edge through it. */}
                      {estimate && point.forecast !== undefined ? (
                        <Prism
                          layers={[
                            {
                              id: "estimate",
                              color: ghost,
                              from: point.value / scale.max,
                              size: (point.forecast - point.value) / scale.max,
                            },
                          ]}
                          cap={ghost}
                          finish="pace"
                          delay={delay}
                        >
                          {view.values ? (
                            <ValueLabel
                              point={point}
                              estimate
                              lit={lit}
                              source={source}
                            />
                          ) : null}
                        </Prism>
                      ) : null}
                    </span>
                  </span>
                  <span className="h-2 shrink-0" />
                  <span className="flex h-8 w-full max-w-[calc(var(--prism-w)+var(--depth))] shrink-0 flex-col items-center pr-(--depth) text-xs leading-4 tabular-nums @[41rem]:flex-row @[41rem]:justify-center @[41rem]:gap-1">
                    <span
                      className={cn(
                        "transition-colors",
                        isSelected
                          ? "font-medium text-foreground"
                          : "text-muted-foreground group-hover/month:text-foreground"
                      )}
                    >
                      {formatAxis(point.month, source)}
                    </span>
                    {point.month === source.openMonth ? (
                      <span className="text-muted-foreground">
                        {zh ? "至今" : "MTD"}
                      </span>
                    ) : null}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Centred under the bars (past the axis gutter); the Total label
          borrows the chip box so it shares the toggles' height and baseline. */}
      <div
        className={cn(
          "grid min-w-0 justify-items-center @[41rem]:flex @[41rem]:justify-center @[41rem]:ps-11",
          KEY_AWAIT_WHOLE
        )}
      >
        {mode === "plans" ? (
          <ToggleGroup
            multiple={false}
            value={filter === "all" ? [] : [filter]}
            onValueChange={(value: string[]) =>
              onFilter(planIdOf(value[0], source) ?? "all")
            }
            spacing={1}
            aria-label={zh ? "按品类筛选" : "Isolate a plan"}
            className="flex max-w-full flex-wrap justify-center gap-y-2 whitespace-nowrap"
          >
            {source.plans.map((plan) => (
              <ToggleGroupItem
                key={plan.id}
                value={plan.id}
                className={cn(
                  "gap-0.5 justify-start px-1.5 text-muted-foreground data-pressed:text-foreground @[41rem]:gap-1 @[41rem]:justify-center @[41rem]:px-2",
                  filter !== "all" && filter !== plan.id && "opacity-60"
                )}
              >
                <PlanSwatch color={plan.color} />
                {plan.name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : (
          <span className={cn(toggleVariants(), KEY_ITEM)}>
            <PlanSwatch color={TOTAL_COLOR} />
            {zh
              ? `全部 ${source.plans.length} 种方式合计`
              : `All ${source.plans.length} plans combined`}
          </span>
        )}
        {KEY_END}
      </div>
    </div>
  )
}
