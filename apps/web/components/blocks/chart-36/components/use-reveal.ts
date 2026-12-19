import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"

import { onSmoothFrame, REVEAL } from "./plot-motion"

type Clock = {
  at: number | null
  started: boolean
  held: Animation[]
  all: Animation[]
  done: boolean
  timer: number
}

/** The block's own entrances: never a primitive's loop (a Skeleton's pulse,
 *  a Spinner) or the live ping, which run forever and cannot land. */
export const isEntrance = (animation: Animation): animation is CSSAnimation =>
  animation instanceof CSSAnimation &&
  animation.animationName.startsWith("chart-36-") &&
  animation.animationName !== "chart-36-ping"

/** Joins an element's entrances to the block's one reveal clock. */
export const RevealContext = createContext<(animation: Animation) => void>(
  (animation) => animation.finish()
)

/** Callback ref: pins the node's CSS entrances to the reveal clock as it
 *  attaches, before paint, so no frame shows them off the clock. */
export function useRevealRef(settled: boolean) {
  const join = useContext(RevealContext)
  return useCallback(
    (node: Element | null) => {
      // Settled, the sheet drops the entrances: skip the style flush.
      if (!node || settled) return
      for (const animation of node.getAnimations()) {
        if (isEntrance(animation)) join(animation)
      }
    },
    [join, settled]
  )
}

/** The first-load reveal's one clock: entrances wait on their first frame and
 *  start together on the first smooth one; `settle` lands them all at once. */
export function useReveal(frozen: boolean) {
  const [settled, setSettled] = useState(false)
  const clock = useRef<Clock>({
    at: null,
    started: false,
    held: [],
    all: [],
    done: false,
    timer: 0,
  })

  const settle = useCallback(() => {
    const current = clock.current
    if (current.done) return
    current.done = true
    window.clearTimeout(current.timer)
    for (const animation of current.all) animation.finish()
    setSettled(true)
  }, [])

  const start = useCallback(() => {
    const current = clock.current
    if (current.started) return
    current.started = true
    // Reduced motion draws no entrances, so there is nothing to wait for.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return settle()
    onSmoothFrame((at) => {
      if (current.done) return
      current.at = at
      for (const animation of current.held) animation.startTime = at
      current.held = []
      current.timer = window.setTimeout(settle, REVEAL.done)
    })
  }, [settle])

  const join = useCallback(
    (animation: Animation) => {
      const current = clock.current
      // Frozen demo guard: ?demo=frozen lands every entrance settled.
      if (current.done || document.documentElement.dataset.demo === "frozen") {
        animation.finish()
        return
      }
      current.all.push(animation)
      if (current.at !== null) {
        animation.startTime = current.at
        return
      }
      animation.pause()
      current.held.push(animation)
      start()
    },
    [start]
  )

  // Frozen demo guard: the flag lands after hydration, so settle on it.
  useEffect(() => {
    if (frozen) settle()
  }, [frozen, settle])
  useEffect(() => () => window.clearTimeout(clock.current.timer), [])

  return { join, start, settle, settled }
}
