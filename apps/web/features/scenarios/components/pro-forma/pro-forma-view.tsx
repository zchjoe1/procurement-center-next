"use client"

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type PointerEvent,
} from "react"
import {
  DataGrid,
  DataGridContainer,
  dataGridFeatures,
  type DataGridCellsChangeDetails,
  type DataGridCellSelectionSnapshot,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import {
  DataGridCellSelection,
  type DataGridCellSelectionApi,
} from "@/components/reui/data-grid/data-grid-cell-selection"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import {
  useTable,
  type ExpandedState,
  type TableState,
} from "@tanstack/react-table"
import { cn } from "cn"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  GRID_SCROLL_FADE,
  useGridScrollFade,
} from "@/hooks/use-grid-scroll-fade"
import { Detached, useDetachedState } from "@/hooks/use-detached-state"
import { useMounted } from "@/hooks/use-mounted"

import { CELL_EDITOR, CellRefusalTooltip, useCellRefusal } from "./cell-refusal"
import {
  cellSchema,
  createColumns,
  PINNED_END,
  PINNED_START_DESKTOP,
  PINNED_START_PHONE,
  ROW_SIZE,
} from "./columns"
import {
  DEFAULT_HORIZON,
  DEFAULT_INPUTS,
  FIRST_YEAR,
  HORIZON_OPTIONS,
  type ProFormaInputs,
} from "./data"
import { DealToolbar } from "./deal-toolbar"
import { formatAmount, formatPercent } from "./format"
import { refusalOf } from "./form-schemas"
import { ProFormaActionsContext, type ProFormaActions } from "./grid-context"
import { TOAST_SUCCESS_ICON, TOAST_WARNING_ICON, UI_ICONS } from "./icons"
import {
  addLine,
  applyBasis,
  duplicateLine,
  removeLine,
  renameLine,
  resetLine,
  restoreLine,
  setExpenseBasis,
  setIncomeBasis,
  snapshotLine,
  toExpenseBasis,
  toIncomeBasis,
  writeInput,
} from "./inputs"
import { LineSheet, type LineSheetState, type LineValues } from "./line-sheet"
import { computeProForma } from "./model"
import { RemoveLineDialog } from "./remove-line-dialog"
import {
  buildRows,
  DEFAULT_EXPANDED,
  isListTarget,
  SECTION_LIST,
  SECTION_ROW_ID,
  SECTION_TOTAL,
  type GridRow,
  type SectionId,
} from "./rows"
import { TotalsRow } from "./totals-row"
import { DotSeparator, INPUT_TONE } from "./value-faces"
import { DEFAULT_VIEW, ViewMenu, type ViewOptions } from "./view-menu"

const UNDO_TOAST_MS = 8000
const PHONE_QUERY = "(max-width: 639px)"

/** What a line added from a section's plus button is called until renamed. */
const NEW_LINE_LABEL: Partial<Record<SectionId, string>> = {
  revenue: "New Income",
  expense: "New Expense",
  cash: "New Cash Item",
  returns: "New Return",
}

/** The sections that take lines, in the grid's order, for New Line. */
const ADDABLE_SECTIONS: SectionId[] = ["revenue", "expense", "cash", "returns"]

const TABLE_LAYOUT = {
  dense: true,
  headerSticky: true,
  columnsPinnable: true,
  // Arms the label column's autoSize; every column still opts out of drags.
  columnsResizable: true,
  cellSelection: true,
  // First click focuses a cell, a second opens its editor.
  cellEditMode: "click",
  cellEditEnterAdvance: true,
} as const

/**
 * Section bands paint every cell, premixed over the surface, so pinned and
 * focused cells keep the hue; hover deepens the whole row one step.
 */
const SECTION_BANDS = cn(
  "data-[row-id=section-growth]:[&>td[class]]:bg-[color-mix(in_oklab,var(--muted)_70%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]! data-[row-id=section-growth]:hover:[&>td[class]]:bg-[color-mix(in_oklab,var(--muted)_100%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]!",
  "data-[row-id=section-revenue]:[&>td[class]]:bg-[color-mix(in_oklab,var(--color-emerald-500)_10%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]! data-[row-id=section-revenue]:hover:[&>td[class]]:bg-[color-mix(in_oklab,var(--color-emerald-500)_18%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]!",
  "data-[row-id=section-expense]:[&>td[class]]:bg-[color-mix(in_oklab,var(--color-amber-500)_10%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]! data-[row-id=section-expense]:hover:[&>td[class]]:bg-[color-mix(in_oklab,var(--color-amber-500)_18%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]!",
  "data-[row-id=section-noi]:[&>td[class]]:bg-[color-mix(in_oklab,var(--color-sky-500)_10%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]! data-[row-id=section-noi]:hover:[&>td[class]]:bg-[color-mix(in_oklab,var(--color-sky-500)_18%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]!",
  "data-[row-id=section-cash]:[&>td[class]]:bg-[color-mix(in_oklab,var(--color-orange-500)_10%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]! data-[row-id=section-cash]:hover:[&>td[class]]:bg-[color-mix(in_oklab,var(--color-orange-500)_18%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]!",
  "data-[row-id=section-returns]:[&>td[class]]:bg-[color-mix(in_oklab,var(--color-violet-500)_10%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]! data-[row-id=section-returns]:hover:[&>td[class]]:bg-[color-mix(in_oklab,var(--color-violet-500)_18%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]!",
  // A section row is one toggle: no cell outline, no fill handle.
  "[&[data-row-id^=section-]_[data-slot=data-grid-cell-fill-handle]]:hidden [&[data-row-id^=section-]>td]:before:hidden",
  "[&:not([data-row-id^=section-])]:cursor-default",
  // The filler stretches to the floor and keeps every column's lines and tones.
  "data-[row-id=filler]:pointer-events-none data-[row-id=filler]:[&>td]:h-[var(--dga7-filler,28px)] [&[data-row-id=filler]>td]:before:hidden"
)

const TABLE_CLASS_NAMES = {
  // 12px figures; the totals band stays in view at the bottom.
  base: "text-xs [&_tfoot_td]:bg-card [&_tfoot_td]:sticky [&_tfoot_td]:bottom-0 [&_tfoot_td]:z-40 [&_tfoot_td:first-child]:z-50 [&_tfoot_td]:h-7 [&_tfoot_td]:py-0 [&_tfoot_td]:border-t",
  // One grey band, one size and one tone for every header cell. The names
  // as every other grid in Margin sets them, 12px regular and muted (the
  // sorting headers' look; Controls' HEADER_ROW); the block's were medium in
  // the foreground (2026-11-17, standard type).
  header:
    "[&_th]:bg-muted! [&_th]:h-7 [&_th]:py-0 [&_th]:font-normal [&_th]:text-secondary-foreground/80",
  bodyRow: cn("[&>td]:h-7 [&>td]:py-0", SECTION_BANDS),
}

/**
 * The sideways bar, a hairline: a 1px rule for the track, a flush thumb, no
 * gaps. There is no vertical bar: the rows fade at the header and the totals
 * while more sit past them (GRID_SCROLL_FADE), as the Budget grid's do.
 */
const SCROLLBARS = cn(
  "[--data-grid-scrollbar-size:9px]",
  // Focus frame, range and cell editor read blue, the input colour, not black.
  "[--primary:var(--color-blue-600)] dark:[--primary:var(--color-blue-500)]",
  "[&_[data-slot=data-grid-scrollbar]]:m-0 [&_[data-slot=data-grid-scrollbar]]:p-0 [&_[data-slot=data-grid-scrollbar][data-orientation=horizontal]]:border-t-border",
  "[&_[data-slot=data-grid-thumb]]:bg-neutral-400/20 dark:[&_[data-slot=data-grid-thumb]]:bg-neutral-500/40",
  // The footer's actions slot is the grid's fill cell: gutter tone, and the
  // pinned column's start edge it does not draw on its own.
  "[&_[data-slot=data-grid-table-fill-foot-cell]]:border-s [&_[data-slot=data-grid-table-fill-foot-cell]]:border-border [&_[data-slot=data-grid-table-fill-foot-cell]]:bg-muted!"
)

/**
 * The first paint, before the grid has measured. The grid hands the label
 * column (meta.autoSize) the container's free width only once it runs in the
 * browser; the server HTML drew it at its starting 120px, so every column
 * after it then jumped right (563px at 1920 wide). Until then CSS draws the
 * same geometry: the table at least as wide as its container, the label the
 * width the other columns leave. A fixed-layout table sizes a column from its
 * <col> and its header cell, so both go auto.
 *
 * The same for height, now the grid fills the window: where the rows leave
 * room, the filler row stretches to the floor only once the grid has
 * measured, and until then the totals sat right under the last row. A
 * percentage row is the one that takes a table's spare height.
 *
 * A phone drops the pinned actions column, which the server cannot know, so
 * until then it sits where it will: at the table's end, not over the figures.
 */
const PREFILL = cn(
  "data-prefill:[&_[data-slot=data-grid-table]]:min-w-full!",
  "data-prefill:[&_col[style*='--col-label-size']]:w-auto!",
  "data-prefill:[&_thead_th[data-col-id=label]]:w-auto!",
  "data-prefill:[&_[data-slot=data-grid-table-viewport]:has(tr[data-row-id=filler])]:h-full! data-prefill:[&_[data-slot=data-grid-table]:has(tr[data-row-id=filler])]:h-full! data-prefill:[&_[data-slot=scroll-area-content]:has(tr[data-row-id=filler])]:h-full!",
  "data-prefill:[&_tr[data-row-id=filler]>td]:h-full!",
  "max-sm:data-prefill:[&_[data-pinned=end]]:static!"
)

// The tools sit at the header's right edge, placed by their own width. A
// slow device paints before the last of them has arrived, and the horizon
// select then stepped left as the rest landed (246px at 20x CPU). The group
// shows once its last node, the marker that ends it, is in the document, as
// the app header's actions do.
const TOOLS_AWAIT_WHOLE = "[&:not(:has(>[data-tools-end]))]:invisible"
/** The marker TOOLS_AWAIT_WHOLE waits for. Not rendered, so it takes no gap. */
const TOOLS_END = <span data-tools-end hidden />

/**
 * The legend comes after the grid in the HTML. Until the browser has read it
 * the grid is a legend taller, so on a slow load the pinned Total ROI could
 * draw 35px low for a frame and step up when the legend landed. It sits that
 * frame out and appears in place. Keyed to PREFILL's attribute, so a mounted
 * grid never hides it.
 */
const TOTALS_AWAIT_LEGEND =
  "[&:not(:has(>[data-slot=grid-legend]))_[data-prefill]_tfoot]:invisible"

/**
 * The line sheet and the remove dialog. Their state is detached from the
 * view: opening or closing one re-rendered every row and cell of the grid
 * for nothing, so only the two of them read it.
 */
interface Overlays {
  sheetState: LineSheetState | null
  sheetOpen: boolean
  /** The row the remove dialog asks about, kept while it closes. */
  pending: GridRow | null
  confirmOpen: boolean
}
const NO_OVERLAYS: Overlays = {
  sheetState: null,
  sheetOpen: false,
  pending: null,
  confirmOpen: false,
}

/** Sections that hold lines, for toggling one out of an expand-all state. */
const TOGGLEABLE = Object.keys(DEFAULT_EXPANDED)

const getRowId = (row: GridRow) => row.id
const getSubRows = (row: GridRow) => row.subRows

/** Every slice but cell selection: a focus move never re-renders the view. */
function selectGridState(state: TableState<DataGridFeatures>) {
  const { cellSelection: _cellSelection, ...rest } = state
  return rest
}

function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE_QUERY)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

/** Phones freeze only the label, so the year columns keep some room. */
function useIsPhone() {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false
  )
}

function notify(title: string, description: string, undo?: () => void) {
  toast.success(title, {
    icon: TOAST_SUCCESS_ICON,
    description,
    duration: undo ? UNDO_TOAST_MS : undefined,
    action: undo ? { label: "Undo", onClick: undo } : undefined,
  })
}

/** The row's own actions button, where focus lands after a sheet or dialog. */
const actionsTrigger = (rowId: string) =>
  document.querySelector<HTMLElement>(
    `[data-row-id="${rowId}"] [data-row-actions]`
  )

export function ProFormaView() {
  const [inputs, setInputs] = useState<ProFormaInputs>(DEFAULT_INPUTS)
  const [horizon, setHorizon] = useState(DEFAULT_HORIZON)
  const [selectedYear, setSelectedYear] = useState(0)
  const [view, setView] = useState<ViewOptions>(DEFAULT_VIEW)
  const [expanded, setExpanded] = useState<ExpandedState>(DEFAULT_EXPANDED)
  const overlays = useDetachedState(NO_OVERLAYS)
  // Where focus returns once a sheet or dialog closes.
  const returnRowRef = useRef<string | null>(null)
  const nextId = useRef(1)
  const selectionRef = useRef<DataGridCellSelectionApi | null>(null)
  // The cell a pointer went down on, so one press opens an input's editor.
  const pressedCellRef = useRef<string | null>(null)
  // A line just added from a plus button, whose name opens once it renders.
  const nameNextRef = useRef<string | null>(null)
  // A line just added from the sheet, scrolled into view once it renders.
  const revealNextRef = useRef<string | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  // Where focus returns when no row opened the sheet.
  const newLineRef = useRef<HTMLButtonElement>(null)
  // The rows' fade under the header and over the totals, on the grid's wrapper.
  const { onScrollCapture: handleFadeScroll } = useGridScrollFade(gridRef)
  const isPhone = useIsPhone()
  const mounted = useMounted()

  const model = useMemo(
    () => computeProForma(inputs, horizon),
    [inputs, horizon]
  )
  const rows = useMemo(
    () => buildRows(inputs, model, view),
    [inputs, model, view]
  )
  const rowById = useMemo(
    () =>
      new Map(
        rows
          .flatMap((row) => [row, ...(row.subRows ?? [])])
          .map((row) => [row.id, row])
      ),
    [rows]
  )

  // A section row only toggles: its cells never take focus, or a second press
  // would ask the grid to activate the cell and press its plus button.
  const handleSectionPress = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    if (target.closest("button, a, [role=checkbox]")) return
    if (target.closest("tr[data-row-id^=section-]")) event.stopPropagation()
  }

  const handlePressCapture = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    const cell = target.closest<HTMLElement>("td[data-col-id]")
    const rowId = cell?.closest<HTMLElement>("tr[data-row-id]")?.dataset.rowId
    pressedCellRef.current =
      cell && rowId ? `${rowId}:${cell.dataset.colId}` : null
  }

  // A press on an editable cell edits it at once; arrow keys only move focus.
  const handleSelectionChange = (snapshot: DataGridCellSelectionSnapshot) => {
    const focused = snapshot.focused
    if (!focused) return
    const pressed = pressedCellRef.current
    pressedCellRef.current = null
    if (pressed !== `${focused.rowId}:${focused.columnId}`) return
    const row = rowById.get(focused.rowId)
    const editable =
      (focused.columnId === "monthly" && row?.input) ||
      (focused.columnId === "label" && isListTarget(row?.input))
    if (editable)
      selectionRef.current?.focusCell(focused.rowId, focused.columnId, {
        edit: true,
      })
  }

  useEffect(() => {
    const id = nameNextRef.current
    if (!id || !rowById.has(id)) return
    nameNextRef.current = null
    // Once this commit settles, straight into the new row's name editor.
    queueMicrotask(() =>
      selectionRef.current?.focusCell(id, "label", { edit: true })
    )
  }, [rowById])

  // A line added from the sheet can land under the fold: the sheet hands
  // focus to its row, which does not scroll the grid. This brings the row
  // clear of the sticky header and the pinned totals, and one row further,
  // out of the fade the rows take at an edge with more past it.
  useEffect(() => {
    const id = revealNextRef.current
    if (!id || !rowById.has(id)) return
    revealNextRef.current = null
    const viewport = gridRef.current?.querySelector<HTMLElement>(
      "[data-slot=scroll-area-viewport]"
    )
    const row = viewport?.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`)
    if (!viewport || !row) return
    const box = viewport.getBoundingClientRect()
    const top =
      box.top + (viewport.querySelector("thead")?.offsetHeight ?? 0) + ROW_SIZE
    const bottom =
      box.bottom -
      (viewport.querySelector("tfoot")?.offsetHeight ?? 0) -
      ROW_SIZE
    const rect = row.getBoundingClientRect()
    if (rect.top < top) viewport.scrollTop -= top - rect.top
    else if (rect.bottom > bottom) viewport.scrollTop += rect.bottom - bottom
  }, [rowById])

  // The filler takes the height the rows leave, so the totals sit at the floor.
  const fillerRef = useRef(ROW_SIZE)
  const fitFiller = useCallback(() => {
    const root = gridRef.current
    const viewport = root?.querySelector<HTMLElement>(
      "[data-slot=scroll-area-viewport]"
    )
    const grid = viewport?.querySelector("table")
    if (!root || !viewport || !grid) return
    const over = grid.getBoundingClientRect().height - viewport.clientHeight
    const next = Math.max(ROW_SIZE, Math.floor(fillerRef.current - over))
    if (next === fillerRef.current) return
    fillerRef.current = next
    root.style.setProperty("--dga7-filler", `${next}px`)
  }, [])
  // Every commit can add or fold rows; refit before paint.
  useLayoutEffect(fitFiller)
  useLayoutEffect(() => {
    const viewport = gridRef.current?.querySelector(
      "[data-slot=scroll-area-viewport]"
    )
    if (!viewport) return
    const observer = new ResizeObserver(fitFiller)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [fitFiller])

  // An editor opening on a bare zero starts empty, so typing replaces it.
  useEffect(() => {
    const grid = gridRef.current
    if (!grid) return
    const clearZero = (records: MutationRecord[]) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          const input =
            node instanceof HTMLElement
              ? node.matches(CELL_EDITOR)
                ? node
                : node.querySelector(CELL_EDITOR)
              : null
          if (!(input instanceof HTMLInputElement)) continue
          if (input.value.trim() !== "0") continue
          // The native setter plus an input event keeps the editor draft in step.
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            "value"
          )?.set?.call(input, "")
          input.dispatchEvent(new Event("input", { bubbles: true }))
        }
      }
    }
    const observer = new MutationObserver(clearZero)
    observer.observe(grid, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  // Leaving the grid, by press or by Tab, drops the focused cell's frame.
  useEffect(() => {
    const outside = (target: EventTarget | null) =>
      target instanceof Node && !gridRef.current?.contains(target)
    const onPress = (event: globalThis.PointerEvent) => {
      if (outside(event.target)) selectionRef.current?.clearSelection()
    }
    // An editor closing leaves no target; only a real move away counts.
    const onFocusOut = (event: FocusEvent) => {
      if (outside(event.relatedTarget)) selectionRef.current?.clearSelection()
    }
    const grid = gridRef.current
    document.addEventListener("pointerdown", onPress)
    grid?.addEventListener("focusout", onFocusOut)
    return () => {
      document.removeEventListener("pointerdown", onPress)
      grid?.removeEventListener("focusout", onFocusOut)
    }
  }, [])

  const focus = Math.min(selectedYear, horizon - 1)
  const columns = useMemo(
    () => createColumns(horizon, view.highlight ? focus : null),
    [horizon, focus, view.highlight]
  )

  const tableOptions = useMemo(
    () => ({
      features: dataGridFeatures,
      columns,
      data: rows,
      getRowId,
      getSubRows,
      getRowCanExpand: (row: { original: GridRow }) =>
        Boolean(row.original.subRows?.length),
      state: {
        expanded,
        columnVisibility: { monthly: view.showMonthly },
        columnPinning: isPhone
          ? { start: PINNED_START_PHONE, end: [] }
          : { start: PINNED_START_DESKTOP, end: PINNED_END },
      },
      onExpandedChange: setExpanded,
      // Every write rebuilds the rows; open sections and the focus stay put.
      autoResetExpanded: false,
      autoResetCellSelection: false,
      paginateExpandedRows: false,
      manualPagination: true,
    }),
    [columns, rows, expanded, view.showMonthly, isPhone]
  )
  const table = useTable(tableOptions, selectGridState)

  // ── Writes ──

  const newId = () => `custom-${nextId.current++}`

  const { store: refusalStore, refuse } = useCellRefusal(gridRef, selectionRef)
  // The rows a refusal is checked against, for the write handler below,
  // which keeps one identity for the grid.
  const rowByIdRef = useRef(rowById)
  useLayoutEffect(() => {
    rowByIdRef.current = rowById
  }, [rowById])

  const handleCellsChange = useCallback(
    (details: DataGridCellsChangeDetails<GridRow>) => {
      setInputs((current) => {
        let next = current
        for (const change of details.changes) {
          const target = change.row.input
          if (!target) continue
          if (change.columnId === "monthly") {
            const value = typeof change.value === "number" ? change.value : 0
            next = writeInput(next, target, value)
          } else if (
            change.columnId === "label" &&
            isListTarget(target) &&
            typeof change.value === "string" &&
            change.value.trim()
          ) {
            next = renameLine(next, target, change.value.trim())
          }
        }
        return next
      })
      // A single edit speaks through the grid; a paste or fill reports back.
      if (details.source !== "edit" && details.changes.length > 1) {
        notify(
          "Cells updated",
          `${details.changes.length} inputs changed by ${details.source}.`
        )
      }
      // A typed value refused on Enter or Tab goes back into its editor,
      // which says why; a paste, a fill or a click away reports here.
      const [refused] = details.rejected
      const row = refused && rowByIdRef.current.get(refused.rowId)
      const schema = row && cellSchema(refused.columnId, row)
      const reopened =
        details.source === "edit" &&
        schema &&
        document.activeElement?.matches(CELL_EDITOR) &&
        refuse(refused, (text) => refusalOf(schema, text))
      if (details.rejected.length && !reopened) {
        toast.warning("Some cells kept their value", {
          icon: TOAST_WARNING_ICON,
          description: `${details.rejected.length} ${details.rejected.length === 1 ? "cell is" : "cells are"} calculated, not a number or out of range.`,
        })
      }
    },
    [refuse]
  )

  // `returnRowId` is null for New Line, which has no row behind it.
  const openSheet = (state: LineSheetState, returnRowId: string | null) => {
    returnRowRef.current = returnRowId
    overlays.set({ sheetState: state, sheetOpen: true })
  }

  // New Line offers the sections on screen; Returns can be hidden in View.
  const addableSections = ADDABLE_SECTIONS.filter(
    (section) => section !== "returns" || view.showReturns
  )

  const saveLine = (values: LineValues) => {
    const { sheetState } = overlays.get()
    if (!sheetState || sheetState.mode === "view") return
    if (sheetState.mode === "create") {
      const { section } = values
      const kind = SECTION_LIST[section]
      if (!kind) return
      const id = newId()
      setInputs((current) =>
        addLine(current, kind, id, values.label, values.amount, values.basis)
      )
      setExpanded((current) =>
        current === true
          ? true
          : { ...current, [SECTION_ROW_ID[section]]: true }
      )
      returnRowRef.current = id
      revealNextRef.current = id
      notify(
        "Line added",
        `${values.label} now counts toward ${SECTION_TOTAL[section]}.`,
        () => setInputs((current) => removeLine(current, { kind, id }))
      )
    } else {
      const { row } = sheetState
      const target = row.input
      if (!target) return
      setInputs((current) => {
        let next = values.basis
          ? applyBasis(current, target, values.basis)
          : current
        next = writeInput(next, target, values.amount)
        return values.label && isListTarget(target)
          ? renameLine(next, target, values.label)
          : next
      })
      notify("Line saved", `${values.label || row.label} feeds every year.`)
      // An edit that started from the line's view goes back to it.
      if (sheetState.fromView) {
        overlays.set({ sheetState: { mode: "view", row } })
        return
      }
    }
    overlays.set({ sheetOpen: false })
  }

  const removeRow = (row: GridRow) => {
    if (!isListTarget(row.input)) return
    const target = row.input
    const snapshot = snapshotLine(inputs, target)
    setInputs((current) => removeLine(current, target))
    returnRowRef.current = SECTION_ROW_ID[row.section]
    notify(
      "Line removed",
      `${row.label} left the pro forma.`,
      snapshot
        ? () => setInputs((current) => restoreLine(current, target, snapshot))
        : undefined
    )
  }

  const confirmRemove = () => {
    const { pending } = overlays.get()
    if (!pending) return
    removeRow(pending)
    overlays.set({ confirmOpen: false })
  }

  const reset = () => {
    const before = { inputs, horizon }
    setInputs(DEFAULT_INPUTS)
    setHorizon(DEFAULT_HORIZON)
    setSelectedYear(0)
    setExpanded(DEFAULT_EXPANDED)
    notify("Inputs reset", "Every figure is back to the demo deal.", () => {
      setInputs(before.inputs)
      setHorizon(before.horizon)
    })
  }

  const actions: ProFormaActions = {
    focusYear: focus,
    onFocusYear: setSelectedYear,
    onAddLine: (section: SectionId) =>
      openSheet({ mode: "create", section }, SECTION_ROW_ID[section]),
    onQuickAdd: (section: SectionId) => {
      const kind = SECTION_LIST[section]
      const label = NEW_LINE_LABEL[section]
      if (!kind || !label) return
      const id = newId()
      const basis = kind === "expense" ? "annual" : "monthly"
      setInputs((current) => addLine(current, kind, id, label, 0, basis))
      setExpanded((current) =>
        current === true
          ? true
          : { ...current, [SECTION_ROW_ID[section]]: true }
      )
      nameNextRef.current = id
      notify(
        "Line added",
        `Counts toward ${SECTION_TOTAL[section]}. Name it, then set its amount.`,
        () => setInputs((current) => removeLine(current, { kind, id }))
      )
    },
    onViewLine: (row) => openSheet({ mode: "view", row }, row.id),
    onEditLine: (row) => openSheet({ mode: "edit", row }, row.id),
    onDuplicateLine: (row) => {
      if (!isListTarget(row.input)) return
      const target = row.input
      setInputs((current) => duplicateLine(current, target, newId()))
      notify("Line duplicated", `${row.label} Copy sits right under it.`)
    },
    onResetLine: (row) => {
      if (!row.input) return
      const target = row.input
      const snapshot = snapshotLine(inputs, target)
      setInputs((current) => resetLine(current, target))
      notify(
        "Value reset",
        `${row.label} is back to the demo figure.`,
        snapshot
          ? () => setInputs((current) => restoreLine(current, target, snapshot))
          : undefined
      )
    },
    onRemoveLine: (row) => {
      returnRowRef.current = row.id
      overlays.set({ pending: row, confirmOpen: true })
    },
    onCopyRow: (row) => {
      const cells = [
        row.totalLabel ?? row.label,
        ...row.years.map((value) =>
          row.unit === "percent" ? formatPercent(value) : formatAmount(value)
        ),
      ]
      const label = row.totalLabel ?? row.label
      if (!navigator.clipboard) {
        toast.warning("Copy unavailable", {
          icon: TOAST_WARNING_ICON,
          description: "This browser blocks clipboard access here.",
        })
        return
      }
      navigator.clipboard.writeText(cells.join("\t")).then(
        () => notify("Values copied", `${label}, every year.`),
        () =>
          toast.warning("Copy blocked", {
            icon: TOAST_WARNING_ICON,
            description: "Allow clipboard access, then try again.",
          })
      )
    },
    onChangeBasis: (row, basis) => {
      const target = row.input
      if (target?.kind === "expense") {
        const id = target.id
        setInputs((current) =>
          setExpenseBasis(current, model, id, toExpenseBasis(basis))
        )
      } else if (target?.kind === "rent" || isListTarget(target)) {
        const next = toIncomeBasis(basis)
        setInputs((current) => setIncomeBasis(current, target, next))
      } else if (row.loanTerm !== undefined) {
        const termYears = Number(basis)
        if (termYears > 0)
          setInputs((current) => ({
            ...current,
            deal: { ...current.deal, termYears },
          }))
      }
    },
  }

  // A press anywhere on a section row opens or closes it.
  const toggleSection = (row: GridRow) => {
    if (row.level !== "section" || !row.subRows?.length) return
    selectionRef.current?.clearSelection()
    setExpanded((current) => {
      const open =
        current === true
          ? Object.fromEntries(TOGGLEABLE.map((id) => [id, true]))
          : { ...current }
      return { ...open, [row.id]: !open[row.id] }
    })
  }

  // No row opened the sheet, or the row has since gone: New Line.
  const restoreFocus = () => {
    const rowId = returnRowRef.current
    const target = rowId ? actionsTrigger(rowId) : null
    return target ?? newLineRef.current ?? true
  }

  return (
    <ProFormaActionsContext.Provider value={actions}>
      <DataGrid
        table={table}
        recordCount={rows.length - 1}
        onCellsChange={handleCellsChange}
        onRowClick={toggleSection}
        onCellSelectionChange={handleSelectionChange}
        tableLayout={TABLE_LAYOUT}
        tableClassNames={TABLE_CLASS_NAMES}
      >
        {/* From md the block fills the canvas and the grid takes the height
            left, as the P&L's does; below md it runs at the block's height. */}
        <Frame
          dense
          variant="default"
          spacing="default"
          className="@container/pro-forma w-full md:h-full md:min-h-0"
        >
          {/* One row once the frame itself has room for the title beside the
              tools: beside the sidebar the frame is far narrower than the
              window, so the block's `sm` put them side by side too soon. */}
          <FrameHeader className="gap-3 @2xl/pro-forma:flex-row @2xl/pro-forma:items-center @2xl/pro-forma:justify-between">
            <div className="flex min-w-0 flex-col gap-px">
              <FrameTitle>Acquisition Pro Forma</FrameTitle>
              <FrameDescription className="flex flex-wrap items-center gap-x-1.5 text-xs">
                <span className="font-medium text-foreground">
                  Year {focus + 1}
                </span>
                <DotSeparator />
                <span className="tabular-nums">
                  EBITDA {formatAmount(model.noi.years[focus])}
                </span>
                <DotSeparator />
                <span className="tabular-nums">
                  Cash Flow {formatAmount(model.cashFlow.years[focus])}
                </span>
                <DotSeparator />
                <span className="tabular-nums">
                  Total ROI {formatPercent(model.totalRoi[focus])}
                </span>
              </FrameDescription>
            </div>
            <div
              className={cn(
                "flex shrink-0 items-center gap-2",
                TOOLS_AWAIT_WHOLE
              )}
            >
              <Select
                value={String(horizon)}
                items={HORIZON_OPTIONS}
                onValueChange={(value) => {
                  const next = Number(value)
                  if (next) setHorizon(next)
                }}
              >
                <SelectTrigger aria-label="Horizon" className="w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {HORIZON_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <ViewMenu
                view={view}
                onChange={(patch) => setView((prev) => ({ ...prev, ...patch }))}
                onExpandAll={() => setExpanded(true)}
                onCollapseAll={() => setExpanded({})}
              />
              <Button
                type="button"
                variant="outline"
                aria-label="Reset"
                onClick={reset}
              >
                {UI_ICONS.reset}
                <span className="max-sm:sr-only">Reset</span>
              </Button>
              {/* The form with a section to pick; on a phone, the glyph alone. */}
              <Button
                ref={newLineRef}
                type="button"
                aria-label="New Line"
                aria-haspopup="dialog"
                onClick={() =>
                  openSheet(
                    { mode: "create", section: addableSections[0], pick: true },
                    null
                  )
                }
              >
                {UI_ICONS.plus}
                <span className="max-sm:sr-only">New Line</span>
              </Button>
              {TOOLS_END}
            </div>
          </FrameHeader>

          <FramePanel
            className={cn(
              "flex min-h-0 flex-1 flex-col p-0",
              TOTALS_AWAIT_LEGEND
            )}
          >
            <DealToolbar
              deal={inputs.deal}
              model={model}
              onChange={(patch) =>
                setInputs((prev) => ({
                  ...prev,
                  deal: { ...prev.deal, ...patch },
                }))
              }
            />
            <Separator />
            {/* A refused cell is marked aria-invalid on the grid's own editor
                (cell-refusal.tsx), which draws no invalid state: its hairline
                turns destructive here, as a refused Input's border does. */}
            <DataGridContainer className="flex min-h-0 flex-1 flex-col [&_[data-slot=data-grid-cell-editor][aria-invalid=true]]:outline-destructive">
              <div
                ref={gridRef}
                data-prefill={mounted ? undefined : ""}
                // The scroll area's own wrapper takes the height this cell is given.
                className={cn(
                  SCROLLBARS,
                  GRID_SCROLL_FADE,
                  PREFILL,
                  "min-h-0 flex-1 md:*:h-full"
                )}
                onPointerDownCapture={handlePressCapture}
                onMouseDownCapture={handleSectionPress}
                onScrollCapture={handleFadeScroll}
              >
                {/* Sideways only: the rows scroll with no bar of their own. */}
                <DataGridScrollArea
                  orientation="horizontal"
                  className="h-152 md:h-full md:min-h-64 supports-[animation-timeline:scroll()]:[&_[data-slot=scroll-area-viewport]]:scroll-fade-x"
                >
                  <DataGridTable
                    footerContent={
                      <TotalsRow
                        table={table}
                        totalRoi={model.totalRoi}
                        focusYear={view.highlight ? focus : null}
                        stickyLabel={!isPhone}
                      />
                    }
                  />
                </DataGridScrollArea>
              </div>
              {/* Binds the keyboard, editor, clipboard and fill gestures. */}
              <DataGridCellSelection apiRef={selectionRef} />
              <CellRefusalTooltip store={refusalStore} />
            </DataGridContainer>
            <Separator className="relative -mt-px" />
            <div
              // Named so the grid can tell the legend has arrived
              // (TOTALS_AWAIT_LEGEND).
              data-slot="grid-legend"
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-xs text-muted-foreground"
            >
              <span>
                <span className={INPUT_TONE}>Blue figures</span> are inputs.
                Click one to edit, or paste a range.
              </span>
              <span>Year 1 is FY {FIRST_YEAR}. Click a year to focus it.</span>
            </div>
          </FramePanel>
        </Frame>
      </DataGrid>

      <Detached state={overlays}>
        {({ sheetState, sheetOpen, pending, confirmOpen }) => {
          // The view reads the line as it is now, and keeps a removed one
          // while it closes; each year's share is of its section's total.
          const sheetView: LineSheetState | null =
            sheetState?.mode === "view"
              ? {
                  mode: "view",
                  row: rowById.get(sheetState.row.id) ?? sheetState.row,
                }
              : sheetState
          const sheetTotal =
            sheetView?.mode === "view"
              ? (rowById.get(SECTION_ROW_ID[sheetView.row.section]) ?? null)
              : null
          return (
            <>
              <LineSheet
                state={sheetView}
                total={sheetTotal}
                sections={addableSections}
                open={sheetOpen}
                onOpenChange={(open) => overlays.set({ sheetOpen: open })}
                onStateChange={(state) => overlays.set({ sheetState: state })}
                onSave={saveLine}
                onRemove={(row) => {
                  removeRow(row)
                  overlays.set({ sheetOpen: false })
                }}
                finalFocus={restoreFocus}
              />

              <RemoveLineDialog
                label={pending?.label}
                open={confirmOpen}
                onOpenChange={(open) => overlays.set({ confirmOpen: open })}
                onConfirm={confirmRemove}
                finalFocus={restoreFocus}
              />
            </>
          )
        }}
      </Detached>
    </ProFormaActionsContext.Provider>
  )
}
