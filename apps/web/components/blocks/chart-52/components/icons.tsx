import type { ReactNode } from "react"


import type { CurveKey, LayerKey, TrendKey } from "./data"

/** The success toast glyph, shared by every confirmation the widget raises. */
export const TOAST_SUCCESS_ICON = (
  <span aria-hidden="true" />
)

/** The error toast glyph, so a blocked copy reads like every other toast. */
export const TOAST_ERROR_ICON = (
  <span aria-hidden="true" />
)

// prettier-ignore
export const UI_ICONS = {
  chevron:  <span aria-hidden="true" />,
  up:       <span aria-hidden="true" />,
  down:     <span aria-hidden="true" />,
  refresh:  <span aria-hidden="true" />,
  expand:   <span aria-hidden="true" />,
  more:     <span aria-hidden="true" />,
  download: <span aria-hidden="true" />,
  table:    <span aria-hidden="true" />,
  summary:  <span aria-hidden="true" />,
  reset:    <span aria-hidden="true" />,
}

// prettier-ignore
export const CURVE_ICONS: Record<CurveKey, ReactNode> = {
  smooth:   <span aria-hidden="true" />,
  straight: <span aria-hidden="true" />,
}

// prettier-ignore
export const LAYER_ICONS: Record<LayerKey, ReactNode> = {
  points: <span aria-hidden="true" />,
  fill:   <span aria-hidden="true" />,
  grid:   <span aria-hidden="true" />,
}

// prettier-ignore
export const TREND_ICONS: Record<TrendKey, ReactNode> = {
  none:    <span aria-hidden="true" />,
  linear:  <span aria-hidden="true" />,
  average: <span aria-hidden="true" />,
}