import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react"

import { BridgeChart } from "./bridge-chart"
import {
  formatMoney,
  formatSigned,
  formatTick,
  type BridgeStep,
  type Period,
} from "./cashflow"
import {
  BRIDGE_KEYS,
  LAYERS,
  RESERVE_FLOOR,
  type Layers,
  type ViewKey,
} from "./data"
import { FlowsChart } from "./flows-chart"
import { PlotContext } from "./plot-parts"
import { CAP_BOX, LayerSwatch, type SwatchKey } from "./value-faces"

// Strong ease-out: a column is already rising on its first frame.
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)"
// Each column rises from its base, oldest first, in a sweep capped for long windows.
const RISE_MS = 320
const MAX_STAGGER_MS = 24
const MAX_SWEEP_MS = 264
// The lines wipe in step with the columns; dots and labels fade in after.
const WIPE_DELAY_MS = 80
const AFTER_MS = 200
// A Display toggle fades its layer; opacity only, so reduced motion keeps it.
const LAYER_FADE_MS = 150
// A new view, range or granularity settles in from this opacity, briefly.
const SETTLE_FROM = 0.6
const SETTLE_MS = 160
// Slack for the first paint, so the phase never ends before the last mark.
const SLACK_MS = 80

const MOTION_CSS = `
@keyframes c21-rise-up {
  from { clip-path: inset(100% 0 0 0); }
  to { clip-path: inset(0 0 0 0); }
}
@keyframes c21-rise-down {
  from { clip-path: inset(0 0 100% 0); }
  to { clip-path: inset(0 0 0 0); }
}
@keyframes c21-wipe {
  from { clip-path: inset(0 100% 0 0); }
  to { clip-path: inset(0 0 0 0); }
}
@keyframes c21-fade {
  from { opacity: 0; }
}
[data-c21-phase="enter"] [data-c21-rise] {
  animation: c21-rise-up ${RISE_MS}ms ${EASE_OUT} var(--c21-delay, 0ms) backwards;
}
[data-c21-phase="enter"] [data-c21-rise="down"] { animation-name: c21-rise-down; }
[data-c21-phase="enter"] .c21-wipe {
  animation: c21-wipe var(--c21-wipe-ms, 288ms) linear ${WIPE_DELAY_MS}ms backwards;
}
[data-c21-phase="enter"] [data-c21-after] {
  animation: c21-fade ${AFTER_MS}ms ${EASE_OUT} var(--c21-after-ms, 400ms) backwards;
}
.c21-inflow, .c21-outflow, .c21-net, .c21-balance, .c21-reserve {
  transition: opacity ${LAYER_FADE_MS}ms ${EASE_OUT};
}
[data-c21-off~="inflow"] .c21-inflow,
[data-c21-off~="outflow"] .c21-outflow,
[data-c21-off~="net"] .c21-net,
[data-c21-off~="balance"] .c21-balance,
[data-c21-off~="reserve"] .c21-reserve { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  [data-c21-phase="enter"] [data-c21-rise],
  [data-c21-phase="enter"] .c21-wipe,
  [data-c21-phase="enter"] [data-c21-after] { animation: c21-fade 200ms ease backwards; }
}
`

type Phase = "enter" | "rest"

const subscribeNothing = () => () => {}
const readFrozenDemo = () => document.documentElement.dataset.demo === "frozen"

type LegendItem = { key: string; swatch: SwatchKey; label: string }

const RESERVE_ITEM: LegendItem = {
  key: "reserve",
  swatch: "reserve",
  label: `Reserve ${formatTick(RESERVE_FLOOR)}`,
}

function legendOf(
  view: ViewKey,
  layers: Layers,
  opening: number
): LegendItem[] {
  const reserve = layers.reserve ? [RESERVE_ITEM] : []
  if (view === "waterfall")
    return [
      ...BRIDGE_KEYS.map((item) => ({ ...item, swatch: item.key })),
      // The zero line: the waterfall measures every column from the opening.
      {
        key: "opening",
        swatch: "opening",
        label: `Opening ${formatMoney(opening)}`,
      },
      ...reserve,
    ]
  return LAYERS.filter((layer) => layer.key !== "reserve" && layers[layer.key])
    .map((layer): LegendItem => ({ ...layer, swatch: layer.key }))
    .concat(reserve)
}

export const CashflowPlot = memo(function CashflowPlot({
  view,
  periods,
  bridge,
  lowBalance,
  layers,
  slotKey,
}: {
  view: ViewKey
  periods: Period[]
  bridge: { opening: number; steps: BridgeStep[] }
  /** The window's lowest cash on hand; the Flows view marks it when plotted. */
  lowBalance: number
  layers: Layers
  /** Changes with the view, range or granularity, all that move columns. */
  slotKey: string
}) {
  const plotRef = useRef<HTMLDivElement>(null)
  const [plotSize, setPlotSize] = useState<{
    width: number
    height: number
  } | null>(null)
  const syncId = `c21-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  // ?demo=frozen draws the plot settled from the first frame.
  const frozen = useSyncExternalStore(
    subscribeNothing,
    readFrozenDemo,
    () => false
  )
  const count = view === "flows" ? periods.length : bridge.steps.length

  // The entrance belongs to the first draw; a new slot key ends it at once.
  const [motion, setMotion] = useState<{ slotKey: string; phase: Phase }>({
    slotKey,
    phase: "enter",
  })
  if (motion.slotKey !== slotKey) setMotion({ slotKey, phase: "rest" })
  const revealing = motion.phase === "enter" && !frozen
  // Timed by the first draw's columns, the only ones that ever rise.
  const [timing] = useState(() => {
    const stagger = Math.min(
      MAX_STAGGER_MS,
      MAX_SWEEP_MS / Math.max(1, count - 1)
    )
    const sweep = (count - 1) * stagger
    const afterMs = Math.round(sweep + RISE_MS * 0.6)
    return {
      stagger,
      wipeMs: Math.round(count * stagger),
      afterMs,
      enterMs: Math.max(Math.round(sweep + RISE_MS), afterMs + AFTER_MS),
    }
  })
  const ready = plotSize !== null

  useEffect(() => {
    if (!ready || motion.phase !== "enter") return
    // Frozen demo guard: ?demo=frozen pins the demo, so no timer starts.
    if (document.documentElement.dataset.demo === "frozen") return
    const timer = window.setTimeout(
      () => setMotion((current) => ({ ...current, phase: "rest" })),
      timing.enterMs + SLACK_MS
    )
    return () => window.clearTimeout(timer)
  }, [ready, motion.phase, timing.enterMs])

  // The reveal's start on the document timeline, shared by every mark.
  const riseStart = useRef<CSSNumberish | null>(null)
  const join = useCallback((reveal: Animation) => {
    riseStart.current ??= document.timeline.currentTime
    if (riseStart.current !== null) reveal.startTime = riseStart.current
  }, [])
  const latest =
    view === "flows"
      ? (periods[periods.length - 1]?.label ?? "")
      : (bridge.steps[bridge.steps.length - 1]?.label ?? "")
  const scope = useMemo(
    () => ({
      revealing,
      stagger: timing.stagger,
      join,
      count,
      latest,
    }),
    [revealing, timing.stagger, join, count, latest]
  )
  // The low gets a mark only when it is a plotted period-end balance.
  const lowKey =
    periods.find((period) => period.balance === lowBalance)?.key ?? null

  // New columns settle in from the opacity on show, so a quick second change
  // retargets instead of flashing.
  const shownSlot = useRef(slotKey)
  useEffect(() => {
    const plot = plotRef.current
    if (!plot || shownSlot.current === slotKey) return
    shownSlot.current = slotKey
    // Frozen demo guard: ?demo=frozen pins the demo, so nothing animates.
    if (document.documentElement.dataset.demo === "frozen") return
    const from = Math.min(SETTLE_FROM, Number(getComputedStyle(plot).opacity))
    plot.getAnimations().forEach((animation) => animation.cancel())
    plot.animate([{ opacity: from }, { opacity: 1 }], {
      duration: SETTLE_MS,
      easing: EASE_OUT,
    })
  }, [slotKey])

  // Mount the charts at their measured size, so the first paint already has
  // its final geometry. The plot fills the height the page leaves it (at
  // least the block's 304px), so the height is measured with the width.
  useEffect(() => {
    const plot = plotRef.current
    if (!plot) return
    // Only the first size matters; the charts track resizes themselves.
    const observer = new ResizeObserver(([entry]) => {
      setPlotSize({
        width: Math.round(entry.contentRect.width),
        height: Math.round(entry.contentRect.height),
      })
      observer.disconnect()
    })
    observer.observe(plot)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="flex flex-1 flex-col gap-4">
      <style>{MOTION_CSS}</style>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {legendOf(view, layers, bridge.opening).map((item) => (
          <li key={item.key} className="flex h-4 items-center gap-1.5">
            <LayerSwatch layer={item.swatch} />
            <span className={CAP_BOX}>{item.label}</span>
          </li>
        ))}
      </ul>
      <div
        ref={plotRef}
        data-c21-phase={revealing ? "enter" : "rest"}
        data-c21-off={LAYERS.filter((layer) => !layers[layer.key])
          .map((layer) => layer.key)
          .join(" ")}
        style={
          {
            "--c21-wipe-ms": `${timing.wipeMs}ms`,
            "--c21-after-ms": `${timing.afterMs}ms`,
          } as CSSProperties
        }
        className="flex min-h-76 w-full flex-1 flex-col"
      >
        {plotSize !== null && (
          <PlotContext.Provider value={scope}>
            {view === "flows" ? (
              <FlowsChart
                periods={periods}
                lowKey={lowKey}
                width={plotSize.width}
                height={plotSize.height}
                syncId={syncId}
              />
            ) : (
              <BridgeChart
                opening={bridge.opening}
                steps={bridge.steps}
                width={plotSize.width}
                height={plotSize.height}
              />
            )}
          </PlotContext.Provider>
        )}
      </div>
      <ul className="sr-only">
        {view === "flows"
          ? periods.map((period) => (
              <li key={period.key}>
                {period.caption}: {formatMoney(period.inflow)} in,{" "}
                {formatMoney(-period.outflow)} out, net{" "}
                {formatSigned(period.net)}, balance{" "}
                {formatMoney(period.balance)}
              </li>
            ))
          : bridge.steps.map((step) => (
              <li key={step.key}>
                {step.caption}: {formatSigned(step.to - step.from)}, from{" "}
                {formatMoney(step.from)} to {formatMoney(step.to)}
              </li>
            ))}
      </ul>
    </div>
  )
})
