/** A floating panel inset from the viewport, the house sheet. */
// The installed sheet places a right sheet under `data-[side=right]:`, which
// outranks plain utilities, so the block's inset, height and width are
// restated there. iOS PWA (viewport-fit=cover) needs safe-area insets on top of
// the 1rem float margin so the title clears the status bar and the footer
// clears the home indicator. `!h-auto` lets top + bottom decide the height
// instead of 100vh arithmetic, and --sheet-safe-bottom adds a 34px floor in
// standalone mode where env(safe-area-inset-bottom) can report 0.
export const SHEET_SHELL =
  "left-auto flex flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none data-[side=right]:top-[calc(1rem+env(safe-area-inset-top))] data-[side=right]:bottom-[calc(1rem+var(--sheet-safe-bottom))] data-[side=right]:right-[calc(1rem+env(safe-area-inset-right))] data-[side=right]:!h-auto data-[side=right]:w-[min(31rem,calc(100vw-2rem-env(safe-area-inset-left)-env(safe-area-inset-right)))] data-[side=right]:sm:max-w-none"
export const SHEET_FOOTER =
  "bg-muted flex shrink-0 items-center gap-2 border-t px-5 py-3"
export const SHEET_BODY =
  "scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto"
export const HEADER_BAND = "flex shrink-0 flex-col gap-1.5 border-b px-5 py-3.5"
