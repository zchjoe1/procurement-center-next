// A drill pushes the table left as the versions slide in, the donut zooming
// toward them; back reverses both, and any other new view crossfades.
import type { Transition, Variants } from "motion/react"

/** 1 into a browser's versions, -1 back out, 0 any other new view. */
export type SceneDirection = -1 | 0 | 1

/** The house ease-out, for things arriving or settling. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const

/** The house ease-in-out: both views travel across the panel at once. */
const TRAVEL = [0.77, 0, 0.175, 1] as const

/** A push travels; anything else, reduced motion included, is the house
 *  150ms view switch crossfade. */
export function sceneTransition(
  direction: SceneDirection,
  frozen: boolean
): Transition {
  if (frozen) return { duration: 0 }
  return direction === 0
    ? { duration: 0.15, ease: EASE_OUT }
    : { duration: 0.32, ease: TRAVEL }
}

/** A full-width push, so the old table leaves exactly as the new one lands;
 *  the panel clips both. Full transform strings stay on the compositor. */
export const TABLE_VARIANTS: Variants = {
  enter: (direction: SceneDirection) => ({
    opacity: direction === 0 ? 0 : 1,
    transform: `translateX(${direction * 100}%)`,
  }),
  center: { opacity: 1, transform: "translateX(0%)" },
  exit: (direction: SceneDirection) => ({
    opacity: direction === 0 ? 0 : 1,
    transform: `translateX(${direction * -100}%)`,
    pointerEvents: "none",
  }),
}

/** The donut zooms in toward a browser's versions and back out of them. */
export const DONUT_VARIANTS: Variants = {
  enter: (direction: SceneDirection) => ({
    opacity: 0,
    transform: `scale(${1 - direction * 0.1})`,
  }),
  center: { opacity: 1, transform: "scale(1)" },
  exit: (direction: SceneDirection) => ({
    opacity: 0,
    transform: `scale(${1 + direction * 0.1})`,
    pointerEvents: "none",
  }),
}