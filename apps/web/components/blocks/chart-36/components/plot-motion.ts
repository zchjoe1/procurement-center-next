import { type CSSProperties } from "react"

import { type Period } from "./data"

export const EASE_OUT = [0.23, 1, 0.32, 1] as const
const OUT = `cubic-bezier(${EASE_OUT.join(", ")})`
const IN_OUT = "cubic-bezier(0.77, 0, 0.175, 1)"

/** The reveal, in ms from its first smooth frame. */
export const REVEAL = {
  /** Header text, stat tiles and the entry strip rise 4px as they fade in. */
  enter: 280,
  title: 0,
  /** The toolbar's controls follow the title, one step apart. */
  toolbar: 40,
  toolbarStep: 40,
  /** Stat tiles land left to right, each figure still inside its tile. */
  tiles: 100,
  tileStep: 55,
  /** Columns rise from the zero line, left to right. */
  bars: 240,
  barSweep: 280,
  barStepMax: 30,
  rise: 360,
  expenseLag: 35,
  /** The margin line draws once the columns are two-thirds up. */
  draw: 660,
  drawFor: 700,
  /** Points pop as the stroke passes; the live point settles last. */
  pop: 220,
  settle: 250,
  strip: 1300,
  /** Everything has landed; the feed starts posting. */
  done: 1620,
} as const

/** An entrance's delay on the reveal clock, as the CSS variable its sheet
 *  reads: never an inline animation, which reduced motion could not stop. */
export const delayStyle = (
  ms: number
): CSSProperties & { "--chart-36-delay": string } => ({
  "--chart-36-delay": `${Math.round(ms)}ms`,
})

/** The live point settles once the stroke has finished. */
export const LAND_AT = REVEAL.draw + REVEAL.drawFor

/** Under 300ms, eased in and out: every bar is already on screen. */
const MORPH_MS = 280
/** An entering bar waits for the slides to clear its slot, ending with them. */
const ENTER_DELAY_MS = 80
const FADE_OUT_MS = 160
const FADE_IN_MS = 220
const FADE_IN_DELAY_MS = 60
/** A bar laid out again this soon after a regroup morphs; later, it snaps. */
const MORPH_WINDOW_MS = 600
/** A posted entry: what it moved glides there, as a series' data does. */
export const GLIDE_MS = 400
/** It brightens the part it landed in for a beat: a quick rise, a long fall. */
const FLASH_MS = 450

/** Block-scoped entrances, all on the one curve. Reduced motion drops them:
 *  everything shows at once. Settled, the sheet lets go of them. */
export const REVEAL_STYLE = `
@keyframes chart-36-enter { from { opacity: 0; transform: translateY(4px); } }
@keyframes chart-36-rise { from { transform: scaleY(0); } }
@keyframes chart-36-draw { from { clip-path: inset(0 100% 0 0); } }
@keyframes chart-36-pop { from { opacity: 0; transform: scale(0.6); } }
[data-chart-36-enter] { animation: chart-36-enter ${REVEAL.enter}ms ${OUT} var(--chart-36-delay, 0ms) backwards; }
[data-chart-36-rise] { animation: chart-36-rise ${REVEAL.rise}ms ${OUT} var(--chart-36-delay, 0ms) backwards; }
[data-chart-36-draw] { animation: chart-36-draw ${REVEAL.drawFor}ms ${OUT} ${REVEAL.draw}ms backwards; }
[data-chart-36-pop] { animation: chart-36-pop ${REVEAL.pop}ms ${OUT} var(--chart-36-delay, 0ms) backwards; transform-box: fill-box; transform-origin: center; }
[data-chart-36-land] { animation: chart-36-pop ${REVEAL.settle}ms ${OUT} ${LAND_AT}ms backwards; transform-box: fill-box; transform-origin: center; }
@media (prefers-reduced-motion: reduce) {
  :is([data-chart-36-enter], [data-chart-36-rise], [data-chart-36-draw], [data-chart-36-pop], [data-chart-36-land]) { animation: none; }
}
[data-chart-36-settled] :is([data-chart-36-enter], [data-chart-36-rise], [data-chart-36-draw], [data-chart-36-pop], [data-chart-36-land]) { animation: none; }
[data-chart-36-reading] [data-chart-36-col]:not([data-chart-36-lit]) { opacity: 0.3; }
:is([data-chart-36-band], [data-chart-36-dot]):not([data-chart-36-lit]) { opacity: 0; }
@keyframes chart-36-ping {
  0% { transform: scale(1); opacity: 0; }
  12% { opacity: 0.5; }
  100% { transform: scale(2.6); opacity: 0; }
}
.chart-36-ping { opacity: 0; animation: chart-36-ping 2400ms ${OUT} infinite; }
.chart-36-ring { transform-box: fill-box; transform-origin: center; }
@media (prefers-reduced-motion: reduce) {
  .chart-36-ping { animation: none; }
}
`

/** The step between two columns' rises: 4 to 12 columns share one sweep. */
export const staggerOf = (count: number) =>
  Math.min(REVEAL.barStepMax, REVEAL.barSweep / Math.max(1, count - 1))

/** When the ease-out stroke reaches `share` of its length, as a share of its
 *  duration: the curve's progress is 1 - (1 - s)^3, so s has a closed form. */
export function timeAt(share: number) {
  const s = 1 - Math.cbrt(1 - Math.min(Math.max(share, 0), 1))
  const [x1, , x2] = EASE_OUT
  return 3 * (1 - s) ** 2 * s * x1 + 3 * (1 - s) * s ** 2 * x2 + s ** 3
}

type Point = { x: number; y: number }

/** A monotone cubic through the points, as d3's curveMonotoneX draws it:
 *  no overshoot between points, so a glide never kinks. */
export function monotonePath(points: Point[]) {
  const n = points.length
  if (n < 2) return ""
  const [first] = points
  if (n === 2) return `M${first.x},${first.y}L${points[1].x},${points[1].y}`
  const secant = points
    .slice(1)
    .map((point, i) => (point.y - points[i].y) / (point.x - points[i].x || 1))
  const tangent = points.map((point, i) => {
    if (i === 0 || i === n - 1) return 0
    const h0 = point.x - points[i - 1].x
    const h1 = points[i + 1].x - point.x
    const [s0, s1] = [secant[i - 1], secant[i]]
    const p = (s0 * h1 + s1 * h0) / (h0 + h1)
    const sign = (v: number) => (v < 0 ? -1 : 1)
    return (
      (sign(s0) + sign(s1)) *
        Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0
    )
  })
  tangent[0] = (3 * secant[0] - tangent[1]) / 2
  tangent[n - 1] = (3 * secant[n - 2] - tangent[n - 2]) / 2
  let path = `M${first.x},${first.y}`
  for (let i = 0; i < n - 1; i += 1) {
    const [a, b] = [points[i], points[i + 1]]
    const dx = (b.x - a.x) / 3
    path += `C${a.x + dx},${a.y + dx * tangent[i]},${b.x - dx},${b.y - dx * tangent[i + 1]},${b.x},${b.y}`
  }
  return path
}

/** The mount's own frame runs long, so the reveal starts on the first frame
 *  that follows its predecessor within this, or after a few frames. */
const SMOOTH_FRAME_MS = 50
const MAX_WAIT_FRAMES = 6
const FALLBACK_MS = 1000

/** Calls back with the time of the first smooth frame after this one. */
export function onSmoothFrame(start: (at: number) => void) {
  let started = false
  let last: number | undefined
  let frames = 0
  const fire = (at: number) => {
    if (started) return
    started = true
    start(at)
  }
  const tick = (at: number) => {
    frames += 1
    const smooth = last !== undefined && at - last < SMOOTH_FRAME_MS
    if (smooth || frames >= MAX_WAIT_FRAMES) return fire(at)
    last = at
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  window.setTimeout(() => fire(performance.now()), FALLBACK_MS)
}

export type Box = { x: number; y: number; width: number; height: number }

/** A slide under way: where from, where to, and its animation. */
type Flip = {
  from: Box
  to: Box
  animation: Animation
  timing: KeyframeAnimationOptions
}

/** The last layout's bars, kept for the regroup that replaces them, and
 *  each bar's slide by id: Recharts remounts a bar's node on a data change. */
export type Morph = {
  at: number
  from: Map<string, Box>
  flips: Map<string, Flip>
  reduce: boolean
  faded: boolean
}

/** A bar's identity across layouts: its series and the months it covers. */
export const barId = (series: string, start: number, months: number) =>
  `${series}:${start}:${months}`

/** The old layer that fades out above the new layout. */
const FADING = "[data-chart-36-lane], .recharts-cartesian-axis-tick-labels"

function boxOf(node: Element, origin: DOMRect): Box {
  const rect = node.getBoundingClientRect()
  return {
    x: rect.left - origin.left,
    y: rect.top - origin.top,
    width: rect.width,
    height: rect.height,
  }
}

/** Whether a new bar grows from this old one: the same months, or the
 *  middle month of the quarter it joins. */
function continues(next: Period[], start: number, months: number) {
  return next.some(
    (row) =>
      (row.start === start && row.months === months) ||
      (months === 1 &&
        row.months > 1 &&
        row.start + Math.floor(row.months / 2) === start)
  )
}

/** A still copy of an element as it looks now, mid-animation included,
 *  stripped of the hooks that would animate or light it again. Reads only. */
function freeze(node: Element) {
  const copy = node.cloneNode(true)
  if (!(copy instanceof SVGElement)) return null
  const live = [node, ...node.querySelectorAll("*")]
  const still = [copy, ...copy.querySelectorAll("*")]
  live.forEach((source, index) => {
    const target = still[index]
    if (!(target instanceof SVGElement)) return
    const hooks = target
      .getAttributeNames()
      .filter((name) => name.startsWith("data-chart-36-"))
    // Only the block's own hooked elements ever carry a transform.
    if (hooks.length > 0) {
      const { transform } = getComputedStyle(source)
      if (transform !== "none") target.style.transform = transform
    }
    for (const name of hooks) target.removeAttribute(name)
  })
  // Out of the fade-in's reach, which finds the live axis labels by class.
  copy.classList.remove("recharts-cartesian-axis-tick-labels")
  return copy
}

function fadeOut(layer: SVGGElement, copy: SVGElement, blur: boolean) {
  layer.append(copy)
  // The blur blends the outgoing line into the incoming one.
  const frames = blur
    ? [
        { opacity: 1, filter: "blur(0px)" },
        { opacity: 0, filter: "blur(2px)" },
      ]
    : [{ opacity: 1 }, { opacity: 0 }]
  copy
    .animate(frames, { duration: FADE_OUT_MS, easing: OUT, fill: "forwards" })
    .finished.then(
      () => copy.remove(),
      () => copy.remove()
    )
}

/** Measures every bar where it stands, and fades out a copy of each old bar
 *  no new one grows from, of the margin lane and of the axis labels. */
export function captureMorph(
  svg: SVGSVGElement,
  layer: SVGGElement,
  next: Period[]
): Morph {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  // A regroup mid-morph starts over from what is on screen now.
  layer.replaceChildren()
  // Every read first, then every write, so the page lays out once.
  const origin = svg.getBoundingClientRect()
  const from = new Map<string, Box>()
  const leaving: { copy: SVGElement; blur: boolean }[] = []
  for (const bar of svg.querySelectorAll("[data-chart-36-bar]")) {
    const id = bar.getAttribute("data-chart-36-bar") ?? ""
    const [, start, months] = id.split(":").map(Number)
    from.set(id, boxOf(bar, origin))
    const copy = continues(next, start, months) ? null : freeze(bar)
    if (copy) leaving.push({ copy, blur: false })
  }
  for (const group of svg.querySelectorAll(FADING)) {
    const copy = freeze(group)
    const blur = !reduce && group.hasAttribute("data-chart-36-lane")
    if (copy) leaving.push({ copy, blur })
  }
  for (const { copy, blur } of leaving) fadeOut(layer, copy, blur)
  return { at: performance.now(), from, flips: new Map(), reduce, faded: false }
}

/** Whether a regroup is still settling, so a bar laid out now morphs. */
export const isMorphing = (morph: Morph | null): morph is Morph =>
  morph !== null && performance.now() - morph.at < MORPH_WINDOW_MS

/** Where a new bar was: itself, the middle month its quarter absorbed, or
 *  the quarter it split from. */
export function sourceOf(
  morph: Morph | null,
  series: string,
  row: Period
): Box | undefined {
  if (!morph) return undefined
  const { from } = morph
  return (
    from.get(barId(series, row.start, row.months)) ??
    (row.months > 1
      ? from.get(barId(series, row.start + Math.floor(row.months / 2), 1))
      : from.get(barId(series, row.start - (row.start % 3), 3)))
  )
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Where a sliding part is now, from its eased progress: the slide is
 *  linear in its box, so no layout read is needed. */
function boxNow({ from, to, animation }: Flip): Box {
  const t = animation.effect?.getComputedTiming().progress ?? 0
  return {
    x: lerp(from.x, to.x, t),
    y: lerp(from.y, to.y, t),
    width: lerp(from.width, to.width, t),
    height: lerp(from.height, to.height, t),
  }
}

/** The transform that lays the new box over the old one, then lets go. */
function slideFrames(from: Box, to: Box): Keyframe[] | null {
  const scaleX = from.width / to.width
  const scaleY = Math.max(from.height / to.height, 0.001)
  const dx = from.x - scaleX * to.x
  const dy = from.y - scaleY * to.y
  const still =
    Math.abs(dx) < 0.5 &&
    Math.abs(dy) < 0.5 &&
    Math.abs(scaleX - 1) < 0.01 &&
    Math.abs(scaleY - 1) < 0.01
  if (still) return null
  return [
    { transform: `matrix(${scaleX}, 0, 0, ${scaleY}, ${dx}, ${dy})` },
    { transform: "none" },
  ]
}

const near = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < 0.5 &&
  Math.abs(a.y - b.y) < 0.5 &&
  Math.abs(a.width - b.width) < 0.5 &&
  Math.abs(a.height - b.height) < 0.5

const running = (flip: Flip | undefined | null) =>
  flip && flip.animation.playState === "running" ? flip : null

/** A slide whose node Recharts replaced: the new node picks it up at the
 *  same frame, on the same clock. */
function carryOn(node: Element, flip: Flip): Flip {
  const target =
    flip.animation.effect instanceof KeyframeEffect
      ? flip.animation.effect.target
      : null
  if (target === node) return flip
  const frames = slideFrames(flip.from, flip.to)
  if (!frames) return flip
  const animation = node.animate(frames, flip.timing)
  // A slide that has not reached its first frame has no start yet: copying
  // that would pause the new one, so it simply starts with it.
  const { startTime } = flip.animation
  if (startTime !== null) animation.startTime = startTime
  flip.animation.cancel()
  return { ...flip, animation }
}

/** Slides and scales a bar from its source box into its new one, or grows
 *  it from the zero line when it has none. Transform only. */
export function morphBar(
  node: SVGGElement,
  morph: Morph | null,
  id: string,
  to: Box,
  source: Box | undefined
) {
  if (!isMorphing(morph) || to.width <= 0 || to.height <= 0) return
  const current = running(morph.flips.get(id))
  // Laid out again by Recharts' second pass, it carries on where it is.
  if (current && near(current.to, to)) {
    morph.flips.set(id, carryOn(node, current))
    return
  }
  current?.animation.cancel()
  if (morph.reduce) {
    const fade = [{ opacity: 0 }, { opacity: 1 }]
    node.animate(fade, { duration: FADE_IN_MS, easing: OUT })
    return
  }
  // Interrupted mid-slide it carries on from where it is; with nothing to
  // come from, it grows out of the zero line.
  const start = current ? boxNow(current) : source
  const from = start ?? { ...to, y: to.y + to.height, height: 0 }
  const frames = slideFrames(from, to)
  if (!frames) return
  // Entering eases out; a bar already on screen eases in and out.
  const timing: KeyframeAnimationOptions = start
    ? { duration: MORPH_MS, easing: IN_OUT }
    : {
        duration: MORPH_MS - ENTER_DELAY_MS,
        delay: ENTER_DELAY_MS,
        easing: OUT,
        fill: "backwards",
      }
  morph.flips.set(id, {
    from,
    to,
    animation: node.animate(frames, timing),
    timing,
  })
}

/** A bar part's last box and the glide it is on, by id. */
export type Tick = { box: Box; flip: Flip | null }

const TICK_TIMING: KeyframeAnimationOptions = {
  duration: GLIDE_MS,
  easing: OUT,
}

/** Glides a bar part from where it stood to its new box after an entry
 *  posts. `still` lands it at once: reduced motion, a regroup, a hidden tab. */
export function tickPart(
  node: SVGGElement,
  ticks: Map<string, Tick>,
  id: string,
  to: Box,
  still: boolean
) {
  const last = ticks.get(id)
  const current = running(last?.flip)
  if (!last || still || to.width <= 0 || to.height <= 0) {
    current?.animation.cancel()
    ticks.set(id, { box: to, flip: null })
    return
  }
  if (near(last.box, to)) {
    if (current) ticks.set(id, { box: to, flip: carryOn(node, current) })
    return
  }
  const from = current ? boxNow(current) : last.box
  current?.animation.cancel()
  const frames = slideFrames(from, to)
  const animation = frames ? node.animate(frames, TICK_TIMING) : null
  ticks.set(id, {
    box: to,
    flip: animation ? { from, to, animation, timing: TICK_TIMING } : null,
  })
}

/** The flash each part is running, so a burst rides one beat. */
const flashing = new WeakMap<Element, Animation>()

/** Brightens the part an entry landed in for a beat, keyed by the entry, so
 *  a node Recharts replaces carries on; a burst coalesces into one beat. */
export function flashPart(
  node: SVGElement,
  flashes: Map<number, number>,
  seq: number
) {
  const now = document.timeline.currentTime
  if (typeof now !== "number") return
  const running = flashing.get(node)
  const busy = running?.playState === "running"
  if (busy && !flashes.has(seq)) {
    flashes.set(seq, Number(running?.startTime ?? now))
    return
  }
  const at = flashes.get(seq) ?? now
  flashes.set(seq, at)
  // Only the latest few entries are ever looked up again.
  for (const key of flashes.keys()) if (key < seq - 8) flashes.delete(key)
  if (busy || now - at >= FLASH_MS) return
  const frames = [
    { opacity: 0 },
    { opacity: 0.32, offset: 0.15 },
    { opacity: 0 },
  ]
  const animation = node.animate(frames, { duration: FLASH_MS, easing: OUT })
  animation.startTime = at
  flashing.set(node, animation)
}

/** Fades the new margin lane and axis labels in under the outgoing copies. */
export function fadeInLayers(host: HTMLElement, morph: Morph | null) {
  if (!isMorphing(morph) || morph.faded) return
  morph.faded = true
  for (const group of host.querySelectorAll(FADING)) {
    group.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: FADE_IN_MS,
      delay: FADE_IN_DELAY_MS,
      easing: OUT,
      fill: "backwards",
    })
  }
}
