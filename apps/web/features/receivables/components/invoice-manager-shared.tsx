import { type ReactNode } from "react"
import { GRID_SCROLL_FADE } from "@/hooks/use-grid-scroll-fade"
import {
  type DataGridI18nOverrides,
} from "@/components/reui/data-grid/data-grid-i18n"
import { cn } from "cn"
import { toast } from "sonner"

import { type PendingConfirm } from "./confirm-dialog"
import { workOf, type Invoice } from "./data"
import { plural } from "./format"
import { TOAST_SUCCESS_ICON } from "./icons"
import { type InvoiceValues } from "./invoice-form"
import { type SheetState } from "./invoice-sheet"

export const UNDO_TOAST_MS = 8000
export const PAGE_SIZES = [20, 50, 100]

/**
 * The invoice sheet and the confirm dialog. Their state is detached from the
 * view: opening one, closing it or moving between invoices in the sheet
 * re-rendered every row and cell of the grid for nothing, so only the two of
 * them read it (hooks/use-detached-state.ts), as the plan pages' grids do.
 */
export interface Overlays {
  /** Kept after the sheet closes, for its exit. */
  sheetState: SheetState | null
  sheetOpen: boolean
  /** What the dialog asks, kept while it closes. */
  pendingConfirm: PendingConfirm | null
  confirmOpen: boolean
}
export const NO_OVERLAYS: Overlays = {
  sheetState: null,
  sheetOpen: false,
  pendingConfirm: null,
  confirmOpen: false,
}

/**
 * The first paint, before the grid has measured. The grid hands Timeline
 * (meta.autoSize) the container's free width only once it runs in the
 * browser; the server HTML drew it at its starting 128px, so every column
 * after it jumped right on load (529px at a 1920px window). Until then CSS
 * draws the same geometry: the table at least as wide as its container and
 * Timeline the width the other columns leave. A fixed-layout table sizes a
 * column from its <col> and its first-row header cell, so both go auto. As
 * the P&L's grid does; see docs/DECISIONS.md.
 */
export const PREFILL = cn(
  "data-prefill:[&_[data-slot=data-grid-table]]:min-w-full!",
  "data-prefill:[&_col[style*='--col-timeline-size']]:w-auto!",
  "data-prefill:[&_thead_th[data-col-id=timeline]]:w-auto!"
)

/**
 * From md the manager fits the height the shell has left (the route's
 * wrapper), as Budgets does: the frame stops there and the rows scroll inside
 * it, under the column header the block makes sticky and over the pagination.
 * The block gave its scroll area no height, so the page scrolled and the
 * header went with it. With few rows the frame ends at the pagination, as the
 * block's does.
 *
 * The cap is on the frame alone. Every box from it down to the scroll
 * viewport is a column that may shrink below its content (min-h-0), so the
 * viewport, the one box that scrolls, is the one that gives. The scroll
 * area's outer wrapper takes no class, so the panel reaches it. Below md the
 * page scrolls, as the block's does. Written out whole, so Tailwind sees them.
 */
export const FIT = {
  frame: "md:max-h-full",
  panel: cn(
    "md:flex md:min-h-0 md:flex-col",
    "md:[&>div:has(>[data-slot=data-grid-scroll-area])]:flex md:[&>div:has(>[data-slot=data-grid-scroll-area])]:min-h-0 md:[&>div:has(>[data-slot=data-grid-scroll-area])]:flex-col"
  ),
  scrollArea: "md:flex md:min-h-0 md:flex-col",
}

/**
 * The rows scroll the way Project Budget's do: no vertical scrollbar, the
 * block's being a thumb flush on the panel's edge, and the rows fade at the
 * header and at the bottom edge while more sit past them, which is what says
 * the grid scrolls (GRID_SCROLL_FADE, the hook the pro forma shares). The
 * sideways bar stays for narrow windows. The hook writes its measures on the
 * panel; the mask is on the scroll area, whose box is the viewport's.
 */
export const SCROLL_AREA = cn(FIT.scrollArea, GRID_SCROLL_FADE)

/** The columns the Columns menu can hide; the rest carry the row. */
export const HIDEABLE_COLUMNS = [
  { id: "timeline", label: "Timeline" },
  { id: "expected", label: "Expected" },
  { id: "next", label: "Next Step" },
  { id: "owner", label: "Owner" },
]

/** The designed states ?demo-state= opens inside the data region. */
export const DEMO_STATES = ["empty", "loading", "error"] as const

export const invoicesLabel = (count: number) => plural(count, "invoice")

/** Module scope: the grid keys its context on these labels' identity. */
export const GRID_I18N = {
  labels: {
    paginationInfo: ({ from, to, count }) =>
      `Showing ${from} to ${to} of ${invoicesLabel(count)}`,
  },
} satisfies DataGridI18nOverrides

/** One toast shape for every write: success icon, and Undo when it can. */
export function notify(title: string, description: string, undo?: () => void) {
  toast.success(title, {
    icon: TOAST_SUCCESS_ICON,
    description,
    duration: undo ? UNDO_TOAST_MS : undefined,
    action: undo ? { label: "Undo", onClick: undo } : undefined,
  })
}

/** An invoice number stays whole, never broken at its hyphen. */
export function NoBreak({ children }: { children: ReactNode }) {
  return <span className="whitespace-nowrap">{children}</span>
}

/** A blank invoice record the form's values fill in. */
export function invoiceFrom(
  values: InvoiceValues,
  base?: Invoice
): Omit<Invoice, "id"> {
  const { customerId } = values
  return {
    number: null,
    sent: [],
    opens: [],
    reminders: [],
    payments: [],
    credit: 0,
    promise: null,
    dispute: null,
    autoRemind: true,
    closedOn: null,
    closeReason: null,
    replacedBy: null,
    notes: [],
    state: "draft",
    ...base,
    // The plan the description names gives the row its glyph; one that names
    // none keeps the glyph it had, or the Growth Plan's when new.
    work: workOf(values.description) ?? base?.work ?? "growth",
    // A new customer starts at their main contact.
    contact: base?.customerId === customerId ? base.contact : 0,
    customerId,
    description: values.description.trim(),
    amount: values.amount,
    currency: values.currency,
    terms: values.terms,
    issued: values.issued,
    ownerId: values.ownerId,
  }
}

// The pager's page buttons sit at the footer's right edge, placed by their
// own width. A slow device paints before the last of them has arrived, and
// the first then stepped left as the rest landed (200px at 20x CPU, on
// Transactions). The footer shows once its last node, the marker that ends
// it, is in the document, as the app header's actions do.
export const PAGER_AWAIT_WHOLE = "[&:not(:has(>[data-pager-end]))]:invisible"
/** The marker PAGER_AWAIT_WHOLE waits for. Not rendered, so it takes no gap. */
export const PAGER_END = <span data-pager-end hidden />

// Export and New Invoice sit at the frame header's right edge, placed by
// their own width; the pair stepped left 156px as New Invoice landed (20x
// CPU at 1920px, 2026-11-17). They show once their marker is in the
// document, as the pager does.
export const ACTIONS_AWAIT_WHOLE = "[&:not(:has(>[data-actions-end]))]:invisible"
