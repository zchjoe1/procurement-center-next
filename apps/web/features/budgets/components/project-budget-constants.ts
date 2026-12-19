"use client"

import { useSyncExternalStore } from "react"
import type { ColumnPinningState, ExpandedState } from "@tanstack/react-table"
import { cn } from "cn"

import { groupRowId } from "./budget-rows"
import { VENDOR_IDS, WORKSTREAM_IDS } from "./data"
import type { PendingRemoval } from "./delete-dialog"
import type { SheetState } from "./line-sheet"

const UNDO_TOAST_MS = 8000

/** The designed states ?demo-state= opens inside the data region. */
const DEMO_STATES = ["empty", "loading", "error"] as const

type SyncTarget = "product" | "raw"

type SyncResponse = {
  ok?: boolean
  running?: boolean
  skipped?: string | null
  message?: string
}

/** The line names stay put while the figures scroll sideways on a phone. */
// From sm the row menu stays in reach while the grid scrolls sideways; on a
// phone the pinned Line already takes most of the width, so it scrolls too.
const COLUMN_PINNING: ColumnPinningState = {
  start: ["select", "line"],
  end: ["actions"],
}
const PHONE_PINNING: ColumnPinningState = { start: ["select", "line"], end: [] }

/** A phone narrows the pinned Line, so the widest figure, Over/Under, still
 *  fits beside it. */
const PHONE_LINE_SIZE = 160

const WIDE = "(min-width: 640px)"

function useWide() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE)
      query.addEventListener("change", onChange)
      return () => query.removeEventListener("change", onChange)
    },
    () => window.matchMedia(WIDE).matches,
    () => true
  )
}

/** Workstreams with open work start open; done and not started ones fold.
 *  Vendors start folded, so the vendor view opens on their subtotals. */
const DEFAULT_EXPANDED: ExpandedState = {
  [groupRowId("workstream", "design")]: true,
  [groupRowId("workstream", "build")]: true,
  [groupRowId("workstream", "integrations")]: true,
  [groupRowId("workstream", "migration")]: true,
}

/** Every group open, in either grouping. */
const ALL_GROUPS_OPEN: ExpandedState = Object.fromEntries([
  ...WORKSTREAM_IDS.map((id) => [groupRowId("workstream", id), true]),
  ...VENDOR_IDS.map((id) => [groupRowId("vendor", id), true]),
])

/** Pinned cells paint the panel's card, under their own lines too: dark
 *  borders are translucent, and the scrolled figures showed through them. */
const PINNED_SURFACE =
  "[--data-grid-surface:var(--frame-panel-bg)] [&_th[data-pinned]]:bg-(--data-grid-surface) [&_[data-pinned]]:bg-clip-border!"

/** Line's own line is the pinned seam; the stock inset edge beside it would
 *  double it to 2px. */
const SINGLE_START_SEAM =
  "[&_td[data-pinned=start]]:shadow-none! [&_th[data-pinned=start]]:shadow-none!"

/** A workstream opens into its lines, so the detail row it would get under
 *  it stays empty and steps out. */
const NO_EMPTY_DETAIL = "[&_tbody>tr:has(>td[colspan]:empty)]:hidden"

/** The body scrolls under a header and totals that stay put, with no
 *  scrollbar of its own: the edge fade shows there is more. Below md the
 *  viewport stops at the block's own height; from md at the height FIT
 *  leaves it. */
const SCROLL_AREA =
  "[&_[data-slot=scroll-area-viewport]]:max-h-129 md:flex md:min-h-0 md:flex-col md:[&_[data-slot=scroll-area-viewport]]:max-h-none"

/**
 * From md the budget fits the height the shell has left (the route's
 * wrapper), as the P&L does: the frame stops there and the rows scroll under
 * the header and the total. With few rows the frame ends at the total, as
 * the block's does, so no filler row is needed.
 *
 * The cap is on the frame alone. Every box from it down to the scroll
 * viewport is a column that may shrink below its content (min-h-0), so the
 * viewport, the one box that scrolls, is the one that gives. No box takes a
 * percentage height: under a max-height those do not resolve.
 */
const FIT = {
  frame: "md:max-h-full",
  panel: "md:flex md:min-h-0 md:flex-col",
  // The grid's wrapper, and the scroll area's own wrapper inside it.
  grid: "md:flex md:min-h-0 md:flex-col md:*:flex md:*:min-h-0 md:*:flex-col",
}

/**
 * The first paint, before the grid has measured. The grid hands Schedule
 * (meta.autoSize) the container's free width only once it runs in the
 * browser; the server HTML drew it at its starting 160px, so every column
 * after it then jumped right (465px at 1920 wide). Until then CSS draws the
 * same geometry: the table at least as wide as its container, Schedule the
 * width the other columns leave. A fixed-layout table sizes a column from its
 * <col> and its header cell, so both go auto.
 *
 * A phone narrows Line and drops the pinned actions column, which the server
 * cannot know either. Until then CSS draws those too: Line and the table at
 * their phone widths, the actions at the table's end, not over the figures.
 */
const PREFILL = cn(
  // 常驻而不是只在 data-prefill：卸载这个 min-width 会让表宽从 1143 掉到
  // 列宽合计 1132，刷新时右缘跳 11px。列宽固定后这条规则不该再被移除。
  "[&_[data-slot=data-grid-table]]:min-w-full!",
  // 照原表（lines/columns.tsx 的 schedule 同款）：name 是 meta.autoSize
  // 吸收列，prefill 期间把它的 col 和表头拉成 auto——SSR 帧浏览器就把
  // 余量全给 name，hydrate 后 autoSize commit 的布局与此一致，刷新不动。
  "data-prefill:[&_col[style*='--col-name-size']]:w-auto!",
  "data-prefill:[&_thead_th[data-col-id=name]]:w-auto!",
  "data-prefill:[&_col[style*='--col-schedule-size']]:w-auto!",
  "data-prefill:[&_thead_th[data-col-id=schedule]]:w-auto!",
  "max-sm:data-prefill:[&_[data-slot=data-grid-table-viewport]]:w-(--budget-phone-width)! max-sm:data-prefill:[&_[data-slot=data-grid-table]]:w-(--budget-phone-width)!",
  "max-sm:data-prefill:[&_[data-slot=data-grid-table]]:[--col-line-size:var(--budget-phone-line)]! max-sm:data-prefill:[&_[data-slot=data-grid-table]]:[--header-line-size:var(--budget-phone-line)]!",
  "max-sm:data-prefill:[&_[data-pinned=end]]:static!"
)

/**
 * The line sheet and the delete dialog. Their state is detached from the
 * view: opening one, closing it or switching the sheet's tab re-rendered
 * every row and cell of the grid for nothing, so only the two of them read
 * it.
 */
interface Overlays {
  sheetState: SheetState | null
  sheetOpen: boolean
  /** What the delete dialog asks, kept while it closes. */
  pendingRemoval: PendingRemoval | null
  removeOpen: boolean
}
const NO_OVERLAYS: Overlays = {
  sheetState: null,
  sheetOpen: false,
  pendingRemoval: null,
  removeOpen: false,
}
const NO_FORECAST: { id: string | null } = { id: null }

export {
  ALL_GROUPS_OPEN,
  COLUMN_PINNING,
  DEFAULT_EXPANDED,
  DEMO_STATES,
  FIT,
  NO_EMPTY_DETAIL,
  NO_FORECAST,
  NO_OVERLAYS,
  PHONE_LINE_SIZE,
  PHONE_PINNING,
  PREFILL,
  SCROLL_AREA,
  SINGLE_START_SEAM,
  PINNED_SURFACE,
  UNDO_TOAST_MS,
  WIDE,
  useWide,
}
export type { Overlays, SyncResponse, SyncTarget }
