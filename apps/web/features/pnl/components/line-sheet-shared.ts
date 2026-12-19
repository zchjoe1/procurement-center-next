export type LineSheetState =
  | { mode: "view"; id: string }
  | { mode: "edit"; id: string }
  /** New Line: the form with no line behind it. */
  | { mode: "create" }

export const SHEET_TABS = ["overview", "months", "notes"] as const
export type SheetTab = (typeof SHEET_TABS)[number]

/** A floating panel inset from the viewport, the house sheet. */
// The installed sheet places a right sheet under `data-[side=right]:`, which
// outranks plain utilities, so the block's inset, height and width are
// restated there; with them the sheet floats 16px in at 31rem, as in the block.
export const SHEET_SHELL =
  "left-auto flex flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none data-[side=right]:inset-y-4 data-[side=right]:right-4 data-[side=right]:h-[calc(100svh-2rem)] data-[side=right]:w-[min(31rem,calc(100vw-2rem))] data-[side=right]:sm:max-w-none"
export const SHEET_FOOTER =
  "bg-muted flex shrink-0 items-center gap-2 border-t px-5 py-3"
export const SHEET_BODY =
  "scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto"
export const HEADER_BAND = "flex shrink-0 flex-col gap-1.5 border-b px-5 py-3.5"
export const ID = "dga15-line"

/** The sheet's own fill, for the isometric marks drawn on it. */
export const SHEET_SURFACE = "var(--popover)"
