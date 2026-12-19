// The rose and the panel move together: a category turns the rose to point
// at its panel as the panel pushes to its services; reduced motion fades.
import type { Transition, Variants } from "motion/react"

/** 1 into a category's services, -1 back out, 0 under reduced motion. */
export type SceneDirection = -1 | 0 | 1

/** The house ease-out, for things arriving or settling. */
const EASE_OUT = [0.23, 1, 0.32, 1] as const

/** The house ease-in-out, for things travelling across the surface. */
const TRAVEL = [0.77, 0, 0.175, 1] as const

/** Which way the panel travels, and whether the demo is frozen. */
export type Scene = { direction: SceneDirection; frozen: boolean }

/** A push travels; reduced motion gets the house 150ms crossfade. */
function sceneTransition({ direction, frozen }: Scene): Transition {
  if (frozen) return { duration: 0 }
  return direction === 0
    ? { duration: 0.15, ease: EASE_OUT }
    : { duration: 0.32, ease: TRAVEL }
}

/** New figures settle; the first view grows each wedge a beat behind the last. */
export const MORPH = { duration: 0.4, ease: EASE_OUT } as const
export const GROW = { duration: 0.45, ease: EASE_OUT, stagger: 0.05 } as const

/** Turning the rose to a category: a spring with the push's pace, so a
 *  second pick mid turn carries on from where the rose is. */
export const TURN: Transition = { type: "spring", duration: 0.45, bounce: 0 }

/** A full-width push the panel clips; timing lives here, so a leaving view
 *  reads the latest scene and never outruns the new one. */
export const PANEL_VARIANTS: Variants = {
  enter: ({ direction }: Scene) => ({
    opacity: direction === 0 ? 0 : 1,
    transform: `translateX(${direction * 100}%)`,
  }),
  center: (scene: Scene) => ({
    opacity: 1,
    transform: "translateX(0%)",
    transition: sceneTransition(scene),
  }),
  exit: (scene: Scene) => ({
    opacity: scene.direction === 0 ? 0 : 1,
    transform: `translateX(${scene.direction * -100}%)`,
    pointerEvents: "none",
    transition: sceneTransition(scene),
  }),
}