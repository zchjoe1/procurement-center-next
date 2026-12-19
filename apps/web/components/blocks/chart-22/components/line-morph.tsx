import {
  createContext,
  useContext,
  useLayoutEffect,
  useSyncExternalStore,
} from "react"
import { animate } from "motion/react"
import { Curve, type CurveProps } from "recharts"

type Pt = { x: number; y: number }

/** The house ease-out at the series' 400ms rhythm. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const
const MORPH_S = 0.4

const sign = (value: number) => (value < 0 ? -1 : 1)

/** d3's monotoneX tangents, so a sample lands on the curve Recharts draws. */
function tangentsOf(points: Pt[]) {
  const last = points.length - 1
  const slope = (index: number) =>
    (points[index + 1].y - points[index].y) /
      (points[index + 1].x - points[index].x) || 0
  if (last === 1) return [slope(0), slope(0)]
  const tangents = points.map((point, index) => {
    if (index === 0 || index === last) return 0
    const before = point.x - points[index - 1].x
    const after = points[index + 1].x - point.x
    const s0 = slope(index - 1)
    const s1 = slope(index)
    const blend = (s0 * after + s1 * before) / (before + after)
    return (
      (sign(s0) + sign(s1)) *
        Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(blend)) || 0
    )
  })
  tangents[0] = (3 * slope(0) - tangents[1]) / 2
  tangents[last] = (3 * slope(last - 1) - tangents[last - 1]) / 2
  return tangents
}

/** `count` points evenly along the curve, ends pinned. Its control points sit
 *  at thirds, so x runs linear in each segment and y is the cubic. */
function resample(points: Pt[], count: number): Pt[] {
  if (points.length === count) return points
  const tangents = tangentsOf(points)
  const span = points.length - 1
  return Array.from({ length: count }, (_, index) => {
    const at = (index * span) / (count - 1)
    const segment = Math.min(Math.floor(at), span - 1)
    const s = at - segment
    const r = 1 - s
    const a = points[segment]
    const b = points[segment + 1]
    const width = b.x - a.x
    return {
      x: a.x + s * width,
      y:
        r * r * r * a.y +
        3 * r * r * s * (a.y + (width * tangents[segment]) / 3) +
        3 * r * s * s * (b.y - (width * tangents[segment + 1]) / 3) +
        s * s * s * b.y,
    }
  })
}

function mix(from: Pt[], to: Pt[], progress: number) {
  const count = Math.max(from.length, to.length)
  const start = resample(from, count)
  const end = resample(to, count)
  return start.map((point, index) => ({
    x: point.x + (end[index].x - point.x) * progress,
    y: point.y + (end[index].y - point.y) * progress,
  }))
}

/** One clock for every line, so they move as one; 1 is at rest. Recharts
 *  remounts a shape on new data, so the lines' state lives here too. */
export function createMorph() {
  let progress = 1
  let controls: { stop: () => void } | undefined
  const listeners = new Set<() => void>()
  const set = (next: number) => {
    progress = next
    for (const listener of listeners) listener()
  }
  // Per line: the frame it last painted and the buckets it was handed, then
  // both as they stood when the running glide began.
  const drawn = new Map<string, Pt[]>()
  const handed = new Map<string, Pt[]>()
  const from = new Map<string, Pt[]>()
  const before = new Map<string, Pt[]>()
  let pending = false
  const copy = (source: Map<string, Pt[]>, into: Map<string, Pt[]>) => {
    into.clear()
    for (const [id, points] of source) into.set(id, points)
  }
  return {
    from,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    read: () => progress,
    /** Holds every line where it is, so a switch mid-glide retargets. */
    start() {
      controls?.stop()
      copy(drawn, from)
      copy(handed, before)
      pending = true
      set(0)
    },
    /** Records a painted frame; the clock starts once new buckets reach a
     *  line, so the first step is as small as Recharts' own. */
    commit(id: string, points: Pt[], target: Pt[]) {
      drawn.set(id, points)
      handed.set(id, target)
      const was = before.get(id)
      const same =
        was?.length === target.length &&
        was.every((point, index) => point.y === target[index].y)
      if (!pending || same) return
      pending = false
      controls = animate(0, 1, {
        duration: MORPH_S,
        ease: EASE_OUT,
        onUpdate: set,
      })
    },
    stop: () => controls?.stop(),
  }
}

type Morph = ReturnType<typeof createMorph>

export const MorphContext = createContext<Morph>(createMorph())

const isPoint = (point: { x: number | null; y: number | null }): point is Pt =>
  point.x !== null && point.y !== null

/** A line shape that glides through a range switch; any other change rides
 *  Recharts' own frames. `ring` marks the open bucket with a hollow ring. */
export function MorphCurve({
  id,
  ring = false,
  ...props
}: CurveProps & { id: string; ring?: boolean }) {
  const morph = useContext(MorphContext)
  const progress = useSyncExternalStore(morph.subscribe, morph.read, morph.read)
  const target = (props.points ?? []).filter(isPoint)
  const from = morph.from.get(id)
  const points =
    progress < 1 && from && from.length > 1 && target.length > 1
      ? mix(from, target, progress)
      : target
  useLayoutEffect(() => {
    morph.commit(id, points, target)
  })
  const end = points[points.length - 1]
  return (
    <>
      <Curve {...props} points={points} />
      {ring && end ? (
        <circle
          cx={end.x}
          cy={end.y}
          r={3.5}
          fill="var(--card)"
          stroke={props.stroke}
          strokeWidth={2}
        />
      ) : null}
    </>
  )
}