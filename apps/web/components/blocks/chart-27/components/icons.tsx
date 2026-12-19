import type { ReactNode } from "react"
import { MoreHorizontalIcon, PieChartIcon } from "lucide-react"

import type { ViewKey } from "./data"

/** The success toast glyph, shared by every confirmation the toolbar raises. */
export const TOAST_SUCCESS_ICON = (
  <span aria-hidden="true" />
)

/** The error toast glyph, so a blocked copy reads like every other toast. */
export const TOAST_ERROR_ICON = (
  <span aria-hidden="true" />
)

/** Chrome glyphs, unsized: the owning Button, Badge, tile or menu item sizes them. */
// prettier-ignore
export const UI_ICONS = {
  globe:    <PieChartIcon aria-hidden="true" />,
  compare:  <span aria-hidden="true" />,
  display:  <span aria-hidden="true" />,
  more:     <MoreHorizontalIcon aria-hidden="true" />,
  download: <span aria-hidden="true" />,
  table:    <span aria-hidden="true" />,
  summary:  <span aria-hidden="true" />,
  reset:    <span aria-hidden="true" />,
  other:    <span aria-hidden="true" />,
  open:     <span aria-hidden="true" />,
  up:       <span aria-hidden="true" />,
  down:     <span aria-hidden="true" />,
  snippet:  <span aria-hidden="true" />,
  retry:    <span aria-hidden="true" />,
  error:    <span aria-hidden="true" />,
}

/** Back out of a browser's versions; it leads its button's label. */
export const BACK_ICON = (
  <span aria-hidden="true" />
)

// prettier-ignore
export const VIEW_ICONS: Record<ViewKey, ReactNode> = {
  browser: <span aria-hidden="true" />,
  engine:  <span aria-hidden="true" />,
}