/**
 * Plot choreography on the layers Recharts paints, through WAAPI only: the
 * lines draw in left to right, each dot settles as the line reaches it and
 * the fill rises last. Trend lines draw in the same way; a curve switch morphs.
 */
import type { TrendKey } from "./data"

// Ease-out cubic; the dot delays invert it, so each dot lands with its line.
const DRAW_EASE = "cubic-bezier(0.33, 1, 0.68, 1)"
const RISE_EASE = "cubic-bezier(0.16, 1, 0.3, 1)"
// A small overshoot, so a dot settles with a tap.
const SETTLE_EASE = "cubic-bezier(0.34, 1.56, 0.64, 1)"
const MORPH_EASE = "cubic-bezier(0.22, 1, 0.36, 1)"
const MORPH_MS = 600

const DRAW_MS = 1100
const LINE_DELAY = { current: 160, prior: 300 } as const

// A clip that opens left to right, wide enough to keep round joins whole.
const WIPE: Keyframe[] = [
  { clipPath: "inset(-8px 100% -8px -8px)" },
  { clipPath: "inset(-8px -8px -8px -8px)" },
]

// Each series tags its curve with data-series and each dot with data-dot.
const LAYER = {
  labels: ".recharts-cartesian-axis-tick-labels",
  grid: ".recharts-cartesian-grid",
  fill: ".recharts-area-area",
  current: '.recharts-line-curve[data-series="current"]',
  prior: '.recharts-line-curve[data-series="prior"]',
  linear: '.recharts-line-curve[data-series="linear"]',
  average: '.recharts-line-curve[data-series="average"]',
  dots: "circle[data-dot]",
  particles: "[data-particles]",
}
const SHAPE = "path.recharts-curve[data-series]"

/** True when the demo is pinned or the reader asked for less motion. */
export function prefersStill() {
  return (
    document.documentElement.dataset.demo === "frozen" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
}

function painted(plot: HTMLElement, dotCount: number) {
  return (
    plot.querySelector(LAYER.current) !== null &&
    plot.querySelector(LAYER.prior) !== null &&
    plot.querySelector(LAYER.fill) !== null &&
    plot.querySelectorAll(LAYER.dots).length >= dotCount
  )
}

/**
 * Calls back once Recharts has painted every layer. A mutation observer
 * runs before the next paint, so the first frame is already the start pose.
 */
export function whenPlotReady(
  plot: HTMLElement,
  dotCount: number,
  onReady: () => void
) {
  if (painted(plot, dotCount)) {
    onReady()
    return () => {}
  }
  const observer = new MutationObserver(() => {
    if (!painted(plot, dotCount)) return
    observer.disconnect()
    onReady()
  })
  observer.observe(plot, { childList: true, subtree: true })
  return () => observer.disconnect()
}

// The entrance. Animations fill backwards only, so the plot rests as rendered.
export function playIntro(plot: HTMLElement, trend: TrendKey) {
  const animations: Animation[] = []
  const fade = (element: Element, delay: number, duration: number) =>
    animations.push(
      element.animate([{ opacity: 0 }, { opacity: 1 }], {
        delay,
        duration,
        easing: "ease-out",
        fill: "backwards",
      })
    )

  plot.querySelectorAll(LAYER.labels).forEach((labels) => fade(labels, 0, 360))
  const grid = plot.querySelector(LAYER.grid)
  if (grid) fade(grid, 60, 480)

  ;(["prior", "current"] as const).forEach((series) => {
    const line = plot.querySelector(LAYER[series])
    if (!line) return
    animations.push(
      line.animate(WIPE, {
        delay: LINE_DELAY[series],
        duration: DRAW_MS,
        easing: DRAW_EASE,
        fill: "backwards",
      })
    )
  })

  // Each dot waits for the wipe to reach it: the wipe eases out, so the
  // time to cover a share p of the width is 1 - cbrt(1 - p).
  const dots = Array.from(plot.querySelectorAll<SVGCircleElement>(LAYER.dots))
  const xs = dots.map((dot) => dot.cx.baseVal.value)
  const left = Math.min(...xs)
  const span = Math.max(...xs) - left || 1
  dots.forEach((dot, index) => {
    const share = (xs[index] - left) / span
    const series = dot.dataset.dot === "prior" ? "prior" : "current"
    const reach = DRAW_MS * (1 - Math.cbrt(1 - share))
    animations.push(
      dot.animate(
        [
          { opacity: 0, transform: "translateY(-6px) scale(0.4)" },
          { opacity: 1, transform: "none" },
        ],
        {
          delay: LINE_DELAY[series] + reach - 40,
          duration: 420,
          easing: SETTLE_EASE,
          fill: "backwards",
        }
      )
    )
  })

  // The drifting dots join once the fill has mostly risen.
  const particles = plot.querySelector(LAYER.particles)
  if (particles) fade(particles, 900, 1200)

  const fill = plot.querySelector(LAYER.fill)
  if (fill) {
    animations.push(
      fill.animate(
        [
          { opacity: 0, transform: "translateY(16px)" },
          { opacity: 1, transform: "none" },
        ],
        { delay: 520, duration: 900, easing: RISE_EASE, fill: "backwards" }
      )
    )
  }

  if (trend !== "none") {
    const line = drawTrend(plot, trend, 1250)
    if (line) animations.push(line)
  }
  return animations
}

/** Draws a trend line in from the left, after an optional delay. */
export function drawTrend(
  plot: HTMLElement,
  trend: Exclude<TrendKey, "none">,
  delay = 0
) {
  const line = plot.querySelector(LAYER[trend])
  return (
    line?.animate(WIPE, {
      delay,
      duration: 820,
      easing: DRAW_EASE,
      fill: "backwards",
    }) ?? null
  )
}

const commands = (d: string) => d.replace(/[^A-Za-z]/g, "")

// Recharts mounts a fresh path when a series reshapes; at an unchanged width
// that is a curve switch, so the new path morphs from the one it replaced.
export function watchMorphs(plot: HTMLElement) {
  const svg = () => plot.querySelector<SVGSVGElement>("svg.recharts-surface")
  let width = svg()?.width.baseVal.value ?? 0
  const shapes = new Map<string, string>()
  const remember = () => {
    width = svg()?.width.baseVal.value ?? 0
    plot.querySelectorAll(SHAPE).forEach((path) => {
      const series = path.getAttribute("data-series")
      const d = path.getAttribute("d")
      if (series && d) shapes.set(series, d)
    })
  }
  remember()
  const observer = new MutationObserver((records) => {
    const held = (svg()?.width.baseVal.value ?? 0) === width
    records.forEach((record) =>
      record.addedNodes.forEach((node) => {
        if (!(node instanceof Element) || !held || prefersStill()) return
        const paths = node.matches(SHAPE)
          ? [node]
          : Array.from(node.querySelectorAll(SHAPE))
        paths.forEach((path) => {
          const series = path.getAttribute("data-series")
          const from = series ? shapes.get(series) : undefined
          const to = path.getAttribute("d")
          if (!from || !to || from === to) return
          // Paths of different lengths cannot interpolate; they snap.
          if (commands(from) !== commands(to)) return
          path.animate([{ d: `path("${from}")` }, { d: `path("${to}")` }], {
            duration: MORPH_MS,
            easing: MORPH_EASE,
          })
        })
      })
    )
    remember()
  })
  observer.observe(plot, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["d", "width"],
  })
  return () => observer.disconnect()
}