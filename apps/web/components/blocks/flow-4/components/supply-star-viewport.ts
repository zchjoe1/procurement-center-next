/**
 * Viewport rules for the supply star map. Cards never move, so expanding or
 * collapsing a branch and switching the period keep the exact same viewport;
 * only the opening load and "collapse all" fit the root tree. Fitting the whole
 * expanded tree is an explicit "fit all" action, handled by the canvas.
 */

export type ViewportTrigger =
  | "initial"
  | "collapse-all"
  | "fit-all"
  | "expand"
  | "collapse"
  | "period"
  | "none"

export type ViewportPlan = { kind: "fit" } | { kind: "none" }

export function planViewportChange(reason: ViewportTrigger): ViewportPlan {
  if (
    reason === "initial" ||
    reason === "collapse-all" ||
    reason === "fit-all"
  ) {
    return { kind: "fit" }
  }
  return { kind: "none" }
}
