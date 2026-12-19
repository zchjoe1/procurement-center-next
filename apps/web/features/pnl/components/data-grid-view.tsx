"use client"

// P&L outlook: the statement grid, its chart band, toolbar, line sheet and
// remove dialog. Owns the view state; use-statement-writes owns the inputs.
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
  type ReactNode,
} from "react"
import {
  DataGrid,
  DataGridContainer,
  dataGridFeatures,
  type DataGridCellSelectionSnapshot,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import {
  DataGridCellSelection,
  type DataGridCellSelectionApi,
} from "@/components/reui/data-grid/data-grid-cell-selection"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import { countFilterRules } from "@/components/reui/filters/filters-query"
import type { FilterQuery } from "@/components/reui/filters/filters-types"
import { Frame, FramePanel } from "@/components/reui/frame"
import {
  useTable,
  type ExpandedState,
  type RowSelectionState,
  type TableState,
} from "@tanstack/react-table"
import { cn } from "cn"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Separator } from "@/components/ui/separator"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Detached, useDetachedState } from "@/hooks/use-detached-state"
import { useMounted } from "@/hooks/use-mounted"
import { useOpenRequest } from "@/components/app-shell/open-requests"

import { CSV_HEAD, isWritable, rowValues } from "./cells"
import { buildChart } from "./chart-model"
import {
  createColumns,
  PINNED_END,
  PINNED_START,
  QUARTER_TOTAL_IDS,
  ROW_HEIGHT,
} from "./columns"
import {
  OWNER_BY_ID,
  REPORT_YEAR,
  SECTION_BY_ID,
  SECTIONS,
  type CompareBase,
  type Confidence,
  type SectionId,
} from "./data"
import { useDemoState } from "./demo-state"
import { parseAmount } from "./format"
import { StatementActionsContext, type StatementActions } from "./grid-context"
import { GridLegend } from "./grid-legend"
import { UI_ICONS } from "./icons"
import type { LineValues } from "./inputs"
import { IsoMark } from "./iso-icons"
import { EMPTY_FILTER_QUERY, matchesLineFilters } from "./line-filters"
import { LineSheet, type LineSheetState } from "./line-sheet"
import { computeStatement, type AnyFigures } from "./model"
import {
  buildRows,
  DEFAULT_FOCUS,
  figuresOfFocus,
  sectionRowId,
  type FocusId,
  type GridRow,
  type RowScope,
} from "./rows"
import { SCROLL_FADE, useScrollFade } from "./scroll-fade"
import { StatementHeader } from "./statement-header"
import { TotalsRow } from "./totals-row"
import { notify, useStatementWrites, warn } from "./use-statement-writes"
import { DEFAULT_VIEW, type ViewOptions } from "./view-menu"

/** Centred by layout, not the stock -50% translate, so 1px lines stay crisp. */
const CRISP_CENTER = "inset-0 m-auto h-fit translate-x-0 translate-y-0"
const PHONE_QUERY = "(max-width: 639px)"
const EDITOR = "input[data-slot=data-grid-cell-editor]"
const DEMO_STATES = ["empty", "loading", "error"] as const
/** Cells that take writes; every other cell stays out of the selection. */
const SELECTABLE_COLUMNS = new Set(["m9", "m10", "m11"])

const TABLE_LAYOUT = {
  dense: true,
  headerSticky: true,
  columnsPinnable: true,
  // Arms the line column's autoSize; every other column opts out of drags.
  columnsResizable: true,
  cellSelection: true,
  // First click focuses a cell, a second opens its editor.
  cellEditMode: "click",
  cellEditEnterAdvance: true,
} as const

/** Section rows carry a faint grey band and margin rows the grid's grey, premixed so
 *  pinned cells keep it; the charted row washes blue over either. */
const ROW_BANDS = cn(
  "[&[data-row-id^=sec-]:hover>td[class]]:bg-[color-mix(in_oklab,var(--muted)_60%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]! [&[data-row-id^=sec-]>td[class]]:bg-[color-mix(in_oklab,var(--muted)_35%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]!",
  "[&[data-row-id^=mgn-]>td]:font-semibold [&[data-row-id^=mgn-]>td[class]]:bg-[color-mix(in_oklab,var(--muted)_60%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]!",
  "[&[data-state=selected][data-row-id]>td[class]]:bg-[color-mix(in_oklab,var(--color-blue-500)_10%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]!",
  // A margin row has no confidence: its box stays empty and hatched.
  "[&[data-row-id^=mgn-]>td[data-col-id=confidence]]:[background-image:repeating-linear-gradient(-45deg,color-mix(in_oklab,var(--border)_30%,transparent)_0_1px,transparent_1px_2px)]",
  // A section or margin row only charts: no cell outline, no fill handle.
  "[&[data-row-id^=mgn-]_[data-slot=data-grid-cell-fill-handle]]:hidden [&[data-row-id^=mgn-]>td]:before:hidden [&[data-row-id^=sec-]_[data-slot=data-grid-cell-fill-handle]]:hidden [&[data-row-id^=sec-]>td]:before:hidden",
  // The filler stretches to the floor and keeps every column's lines.
  "data-[row-id=filler]:pointer-events-none data-[row-id=filler]:[&>td]:h-[var(--dga15-filler,52px)] [&[data-row-id=filler]>td]:before:hidden"
)

const TABLE_CLASS_NAMES = {
  // 12px figures; the operating profit stays in view at the bottom.
  base: "text-xs [&_tfoot_td]:bg-[color-mix(in_oklab,var(--muted)_60%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))] [&_tfoot_td]:sticky [&_tfoot_td]:bottom-0 [&_tfoot_td]:z-40 [&_tfoot_td:first-child]:z-50 [&_tfoot_td]:h-13 [&_tfoot_td]:py-0 [&_tfoot_td]:border-t-0! [&_tfoot_td]:shadow-[0_-1px_0_var(--border)]",
  // One grey band for the label rows; the chart row is the plot's own surface.
  header: cn(
    "[&_th]:h-7 [&_th]:bg-[color-mix(in_oklab,var(--muted)_60%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]! [&_th]:py-0 [&_th]:font-semibold [&_th]:text-foreground",
    "[&_th[data-col-id^=chart-]]:h-36 [&_th[data-col-id^=chart-]]:bg-[color:var(--data-grid-surface,var(--data-grid-card-surface,var(--background)))]!",
    // The column names, the last row, as every other grid in Margin names
    // its columns: regular and muted (Controls' HEADER_ROW). The quarters
    // and the chart's pickers above them keep their weight as group titles;
    // open months keep their blue.
    "[&>tr:last-child>th]:font-normal [&>tr:last-child>th]:text-secondary-foreground/80"
  ),
  // Lines read on one line; section and margin rows carry a second.
  bodyRow: cn(
    "[&>td]:h-9 [&>td]:py-0 [&[data-row-id^=mgn-]>td]:h-13 [&[data-row-id^=sec-]>td]:h-13",
    ROW_BANDS
  ),
}

/** The rows scroll under the header and the totals with no bar of their
 *  own; sideways, on a narrow screen, the grid keeps a thin flush one. */
const SCROLLBARS = cn(
  "[--data-grid-scrollbar-size:9px] [--grid-cell-px:--spacing(2)]",
  // The first column starts where the frame's header and the legend do.
  "[--grid-lead-px:var(--frame-panel-header-px)]",
  // Focus frame, range and cell editor read blue, the input colour, not black.
  "[--primary:var(--color-blue-600)] dark:[--primary:var(--color-blue-500)]",
  "[&_[data-slot=data-grid-scrollbar]]:m-0 [&_[data-slot=data-grid-scrollbar]]:p-0 [&_[data-slot=data-grid-scrollbar][data-orientation=horizontal]]:border-t-border",
  "[&_[data-slot=data-grid-thumb]]:bg-neutral-300 dark:[&_[data-slot=data-grid-thumb]]:bg-neutral-600",
  // Isolated, so the grid's layers stay under any sheet or dialog.
  "relative isolate",
  // The footer's actions slot is the grid's fill cell: gutter tone, and the
  // pinned column's start edge it does not draw on its own.
  "[&_[data-slot=data-grid-table-fill-foot-cell]]:border-s [&_[data-slot=data-grid-table-fill-foot-cell]]:border-border [&_[data-slot=data-grid-table-fill-foot-cell]]:bg-[color-mix(in_oklab,var(--muted)_60%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]! [&_[data-slot=data-grid-table-fill-foot-cell]]:[background-image:repeating-linear-gradient(-45deg,color-mix(in_oklab,var(--border)_30%,transparent)_0_1px,transparent_1px_2px)]"
)

/**
 * The first paint, before the grid has measured. The grid hands the Line
 * column (meta.autoSize) the container's free width, and the filler row the
 * free height, only once it runs in the browser; the server HTML drew both at
 * their starting size, so every column after Line then jumped right (551px at
 * 1920 wide) and the totals row dropped to the floor. Until then CSS draws
 * the same geometry: the table at least as wide and as tall as its container,
 * Line the width the other columns leave, the filler the height the rows
 * leave. A fixed-layout table sizes a column from its <col> and its first-row
 * header cell, so both go auto; a percentage row is the one that takes a
 * table's spare height.
 *
 * A phone drops the pinned actions column, which the server cannot know, so
 * until then it sits where it will: at the table's end, not over the figures.
 */
const PREFILL = cn(
  "data-prefill:[&_[data-slot=data-grid-table]]:min-w-full!",
  "data-prefill:[&_col[style*='--col-label-size']]:w-auto!",
  "data-prefill:[&_thead_th[data-col-id=chart-axis]]:w-auto! data-prefill:[&_thead_th[data-col-id=label]]:w-auto! data-prefill:[&_thead_th[data-col-id=lead]]:w-auto!",
  "data-prefill:[&_[data-slot=data-grid-table-viewport]:has(tr[data-row-id=filler])]:h-full! data-prefill:[&_[data-slot=data-grid-table]:has(tr[data-row-id=filler])]:h-full! data-prefill:[&_[data-slot=scroll-area-content]:has(tr[data-row-id=filler])]:h-full!",
  "data-prefill:[&_tr[data-row-id=filler]>td]:h-full!",
  "max-sm:data-prefill:[&_[data-pinned=end]]:static!"
)

/**
 * The legend comes after the grid in the HTML. Until the browser has read it
 * the grid is a legend taller, so on a slow load the pinned totals drew 35px
 * low for a frame and stepped up when the legend landed. They sit that frame
 * out and appear in place. Keyed to PREFILL's attribute, so a mounted grid
 * never hides them.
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
  /** The line the remove dialog asks about, kept while it closes. */
  pending: string | null
  confirmOpen: boolean
}
const NO_OVERLAYS: Overlays = {
  sheetState: null,
  sheetOpen: false,
  pending: null,
  confirmOpen: false,
}

/** New Line has no line behind it. */
const sheetLineIdOf = (state: LineSheetState | null) =>
  state && state.mode !== "create" ? state.id : null

const getRowId = (row: GridRow) => row.id
const getSubRows = (row: GridRow) => row.subRows

/** Every section open. */
const ALL_OPEN: Record<string, boolean> = Object.fromEntries(
  SECTIONS.map((section) => [sectionRowId(section.id), true])
)

/** The demo opens on the sections a review starts with; the rest fold. */
const FIRST_OPEN: Record<string, boolean> = {
  [sectionRowId("revenue")]: true,
  [sectionRowId("cogs")]: true,
  [sectionRowId("fulfilment")]: true,
}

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

/** Phones drop the pinned actions column so the line names keep room. */
function useIsPhone() {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false
  )
}

/** The row's own actions button, where focus lands after a sheet or dialog. */
const actionsTrigger = (rowId: string) =>
  document.querySelector<HTMLElement>(
    `[data-row-id="${rowId}"] [data-row-actions]`
  )

const csvCell = (value: string) =>
  /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value

/** The grid's empty cell mutes its text; the title takes its weight back. */
function StateMessage({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action: ReactNode
}) {
  return (
    <Empty className="py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        <EmptyTitle className="text-foreground">{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>{action}</EmptyContent>
    </Empty>
  )
}

export function DataGridView() {
  const demo = useDemoState(DEMO_STATES)
  const [retried, setRetried] = useState(false)
  const failed = demo === "error" && !retried
  const gridRef = useRef<HTMLDivElement>(null)
  const writes = useStatementWrites({ emptyDemo: demo === "empty", gridRef })
  const onFadeScroll = useScrollFade(gridRef)
  const { inputs } = writes
  const [view, setView] = useState<ViewOptions>(DEFAULT_VIEW)
  const [expanded, setExpanded] = useState<ExpandedState>(FIRST_OPEN)
  const [focus, setFocus] = useState<FocusId>(DEFAULT_FOCUS)
  const [pinnedMonth, setPinnedMonth] = useState<number | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [filterQuery, setFilterQuery] =
    useState<FilterQuery>(EMPTY_FILTER_QUERY)
  const overlays = useDetachedState(NO_OVERLAYS)
  // The blank line whose name is being typed in the grid.
  const [naming, setNaming] = useState<string | null>(null)
  // Where focus returns once a sheet or dialog closes: a row's actions
  // button, or New Line itself.
  const returnRowRef = useRef<string | null>(null)
  const newLineRef = useRef<HTMLButtonElement>(null)
  const selectionRef = useRef<DataGridCellSelectionApi | null>(null)
  // The cell a pointer went down on, so one press opens an input's editor.
  const pressedCellRef = useRef<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const isPhone = useIsPhone()
  const mounted = useMounted()

  const statement = useMemo(() => computeStatement(inputs), [inputs])

  const query = searchQuery.trim().toLowerCase()
  const ruleCount = countFilterRules(filterQuery)
  const narrowed = query.length > 0 || ruleCount > 0
  const scope = useMemo<RowScope | null>(() => {
    if (!narrowed) return null
    const lines = new Set<string>()
    for (const item of statement.lines) {
      const text = [
        item.line.label,
        SECTION_BY_ID.get(item.line.section)?.label ?? "",
        OWNER_BY_ID.get(item.line.ownerId)?.name ?? "",
      ]
        .join(" ")
        .toLowerCase()
      if (
        (!query || text.includes(query)) &&
        matchesLineFilters(item, filterQuery)
      )
        lines.add(item.line.id)
    }
    // A search can name a section; with rules set, only lines count.
    const sections = new Set(
      query && ruleCount === 0
        ? SECTIONS.filter((section) =>
            section.label.toLowerCase().includes(query)
          ).map((section) => section.id)
        : []
    )
    return { lines, sections }
  }, [narrowed, statement, query, ruleCount, filterQuery])

  const visible = useMemo(
    () =>
      statement.lines.filter(
        (item) =>
          !scope ||
          scope.lines.has(item.line.id) ||
          scope.sections.has(item.line.section)
      ),
    [statement, scope]
  )
  const rows = useMemo(
    () => (failed || demo === "loading" ? [] : buildRows(statement, scope)),
    [statement, scope, failed, demo]
  )
  const rowById = useMemo(() => {
    const map = new Map<string, GridRow>()
    const walk = (list: GridRow[]) => {
      for (const row of list) {
        map.set(row.id, row)
        if (row.subRows) walk(row.subRows)
      }
    }
    walk(rows)
    return map
  }, [rows])

  // A removed line hands the chart back to net revenue.
  const focusFigures: AnyFigures | null =
    figuresOfFocus(statement, focus) ?? figuresOfFocus(statement, DEFAULT_FOCUS)
  const chartFocus =
    focusFigures === figuresOfFocus(statement, focus) ? focus : DEFAULT_FOCUS
  const chart = useMemo(
    () => (focusFigures ? buildChart(focusFigures) : null),
    [focusFigures]
  )
  const chartShown = view.chart && rows.length > 0

  // A section or margin row only charts: its cells never take focus.
  const handleParentPress = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    if (target.closest("button, a, [role=checkbox], [role=combobox]")) return
    if (target.closest("tr[data-row-id^=sec-], tr[data-row-id^=mgn-]"))
      event.stopPropagation()
  }

  const handlePressCapture = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    const cell = target.closest<HTMLElement>("td[data-col-id]")
    const rowId = cell?.closest<HTMLElement>("tr[data-row-id]")?.dataset.rowId
    pressedCellRef.current =
      cell && rowId ? `${rowId}:${cell.dataset.colId}` : null
    // Read-only cells take no frame, and a press there drops the old one.
    const selectable = SELECTABLE_COLUMNS.has(cell?.dataset.colId ?? "")
    if (
      cell &&
      (!selectable ||
        !isWritable(rowById.get(rowId ?? ""), cell.dataset.colId ?? ""))
    )
      selectionRef.current?.clearSelection()
  }

  // A press on an open month edits it at once; arrow keys only move focus.
  const handleSelectionChange = (snapshot: DataGridCellSelectionSnapshot) => {
    const focused = snapshot.focused
    if (!focused) return
    const pressed = pressedCellRef.current
    pressedCellRef.current = null
    if (pressed !== `${focused.rowId}:${focused.columnId}`) return
    if (isWritable(rowById.get(focused.rowId), focused.columnId))
      selectionRef.current?.focusCell(focused.rowId, focused.columnId, {
        edit: true,
      })
  }

  // The filler takes the height the rows leave, down to none, so the bottom
  // line sits at the floor and rows that fit never scroll.
  const fillerRef = useRef(ROW_HEIGHT)
  const fitFiller = useCallback(() => {
    const root = gridRef.current
    const viewport = root?.querySelector<HTMLElement>(
      "[data-slot=scroll-area-viewport]"
    )
    const grid = viewport?.querySelector("table")
    if (!root || !viewport || !grid) return
    const over = grid.getBoundingClientRect().height - viewport.clientHeight
    const next = Math.max(0, Math.floor(fillerRef.current - over))
    if (next === fillerRef.current) return
    fillerRef.current = next
    root.style.setProperty("--dga15-filler", `${next}px`)
  }, [])
  // Only the rows, the open sections and the chart band move the table's
  // height; and once, the hand-over from PREFILL, which had stretched the
  // filler in CSS: refit in the same commit, before the first paint without it.
  useLayoutEffect(fitFiller, [fitFiller, rows, expanded, chartShown, mounted])
  useLayoutEffect(() => {
    const viewport = gridRef.current?.querySelector(
      "[data-slot=scroll-area-viewport]"
    )
    if (!viewport) return
    const observer = new ResizeObserver(fitFiller)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [fitFiller])

  // An editor that opens on the cell's own value replaces it with the first
  // typed character, as a spreadsheet does; arrows and Backspace still edit.
  useEffect(() => {
    const grid = gridRef.current
    if (!grid) return
    const armed = new WeakSet<HTMLInputElement>()
    const onFocusIn = (event: FocusEvent) => {
      const editor = event.target
      if (!(editor instanceof HTMLInputElement) || !editor.matches(EDITOR))
        return
      const figure = grid.querySelector<HTMLElement>(
        "td[data-cell-focused=true] [data-cell-value]"
      )
      const shown =
        Math.abs(parseAmount(figure?.textContent ?? "") ?? NaN) ===
        Math.abs(parseAmount(editor.value) ?? NaN)
      // One opened by a typed key holds that key, not the cell's value.
      if (shown && editor.value) armed.add(editor)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const editor = event.target
      if (!(editor instanceof HTMLInputElement) || !armed.has(editor)) return
      armed.delete(editor)
      const printable =
        event.key.length === 1 &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      if (printable) editor.select()
    }
    grid.addEventListener("focusin", onFocusIn)
    grid.addEventListener("keydown", onKeyDown, true)
    return () => {
      grid.removeEventListener("focusin", onFocusIn)
      grid.removeEventListener("keydown", onKeyDown, true)
    }
  }, [])

  // "/" jumps to search from anywhere in the block, unless a field has focus.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey) return
      const target = event.target as HTMLElement | null
      if (target?.closest("input, textarea, select, [contenteditable=true]"))
        return
      event.preventDefault()
      searchRef.current?.focus()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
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

  const columns = useMemo(
    () => createColumns({ chart: chartShown }),
    [chartShown]
  )

  // The charted row is the one selected row; nothing else selects.
  const rowSelection: RowSelectionState = useMemo(
    () => ({ [chartFocus]: true }),
    [chartFocus]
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
      enableRowSelection: true,
      state: {
        expanded,
        rowSelection,
        columnVisibility: {
          ...view.columns,
          ...Object.fromEntries(
            QUARTER_TOTAL_IDS.map((id) => [id, view.quarterTotals])
          ),
        },
        columnPinning: isPhone
          ? { start: PINNED_START, end: [] }
          : { start: PINNED_START, end: PINNED_END },
      },
      onExpandedChange: setExpanded,
      // Every write rebuilds the rows; open sections and the focus stay put.
      autoResetExpanded: false,
      autoResetCellSelection: false,
      paginateExpandedRows: false,
      manualPagination: true,
    }),
    [columns, rows, expanded, rowSelection, view, isPhone]
  )
  const table = useTable(tableOptions, selectGridState)

  // ── Flows: sheets, the remove dialog, exports ──

  const openRows = (ids: string[], open: boolean) =>
    setExpanded((current) => {
      const next = current === true ? { ...ALL_OPEN } : { ...current }
      for (const id of ids) next[id] = open
      return next
    })

  const openSheet = (state: LineSheetState, returnRowId: string | null) => {
    returnRowRef.current = returnRowId
    overlays.set({ sheetState: state, sheetOpen: true })
  }

  // A notification that names a line opens its view here, as its name does
  // (components/app-shell/open-requests.ts).
  useOpenRequest("pnl-line", (id) => {
    if (inputs.lines.some((line) => line.id === id)) {
      openSheet({ mode: "view", id }, id)
    }
  })

  // The row a form just added, scrolled clear of the sticky header and the
  // totals; focus alone would leave it under one of them.
  const revealRow = (id: string) => {
    const viewport = gridRef.current?.querySelector<HTMLElement>(
      "[data-slot=scroll-area-viewport]"
    )
    const row = viewport?.querySelector(`tr[data-row-id="${id}"]`)
    if (!viewport || !row) return
    const box = viewport.getBoundingClientRect()
    const top = box.top + (viewport.querySelector("thead")?.offsetHeight ?? 0)
    const bottom =
      box.bottom - (viewport.querySelector("tfoot")?.offsetHeight ?? 0)
    const { top: rowTop, bottom: rowBottom } = row.getBoundingClientRect()
    if (rowBottom > bottom) viewport.scrollTop += rowBottom - bottom
    else if (rowTop < top) viewport.scrollTop -= top - rowTop
  }

  const saveLine = (values: LineValues) => {
    const { sheetState } = overlays.get()
    if (!sheetState || sheetState.mode === "view") return
    openRows([sectionRowId(values.section)], true)
    if (sheetState.mode === "create") {
      // As a line added in place: cleared of any search that would hide it.
      // The sheet closes on the grid, where the new row takes the focus.
      clearFilters()
      const id = writes.createLine(values)
      returnRowRef.current = id
      overlays.set({ sheetOpen: false })
      requestAnimationFrame(() => revealRow(id))
      return
    }
    writes.updateLine(sheetState.id, values)
    // Back to the line's view, which now reads the saved figures.
    overlays.set({ sheetState: { mode: "view", id: sheetState.id } })
  }

  const askRemove = (id: string) => {
    if (!inputs.lines.some((line) => line.id === id)) return
    returnRowRef.current = id
    overlays.set({ pending: id, confirmOpen: true })
  }

  const confirmRemove = () => {
    const { pending, sheetState } = overlays.get()
    if (!pending) return
    const line = inputs.lines.find((item) => item.id === pending)
    returnRowRef.current = line ? sectionRowId(line.section) : null
    writes.removeLine(pending)
    // The sheet goes with the line it was showing.
    overlays.set(
      sheetLineIdOf(sheetState) === pending
        ? { confirmOpen: false, sheetOpen: false }
        : { confirmOpen: false }
    )
  }

  const resetAll = () => {
    writes.resetAll()
    setExpanded(FIRST_OPEN)
    setFocus(DEFAULT_FOCUS)
    setPinnedMonth(null)
  }

  const clearFilters = () => {
    setSearchQuery("")
    setFilterQuery(EMPTY_FILTER_QUERY)
  }

  const copyText = (text: string, done: () => void) => {
    if (!navigator.clipboard) {
      warn("Copy unavailable", "This browser blocks clipboard access here.")
      return
    }
    navigator.clipboard
      .writeText(text)
      .then(done, () =>
        warn("Copy blocked", "Allow clipboard access, then try again.")
      )
  }

  /** The statement as shown: each section's lines and total, then margins. */
  const tableOf = () => {
    const lines: string[][] = [CSV_HEAD]
    for (const section of statement.sections) {
      const members = section.lines.filter((item) => visible.includes(item))
      if (members.length === 0) continue
      for (const item of members)
        lines.push(rowValues(item, section.section.label))
      lines.push(rowValues(section, section.section.label))
    }
    for (const margin of statement.margins)
      lines.push(rowValues(margin, "Margin"))
    return lines
  }

  const exportCsv = () => {
    const csv = tableOf()
      .map((line) => line.map(csvCell).join(","))
      .join("\n")
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" })
    )
    const link = document.createElement("a")
    link.href = url
    link.download = `pl-outlook-fy${REPORT_YEAR}.csv`
    link.click()
    URL.revokeObjectURL(url)
    notify(
      "CSV downloaded",
      `${visible.length} lines, FY ${REPORT_YEAR} in $ thousands.`
    )
  }

  const copyRow = (row: GridRow) => {
    const figures = row.figures
    if (!figures) return
    const section =
      figures.kind === "margin"
        ? "Margin"
        : (SECTION_BY_ID.get(
            figures.kind === "line" ? figures.line.section : figures.section.id
          )?.label ?? "")
    const members =
      figures.kind === "section" ? [...figures.lines, figures] : [figures]
    const text = members
      .map((item) => rowValues(item, section).join("\t"))
      .join("\n")
    copyText(text, () =>
      notify("Values copied", `${row.label}, FY ${REPORT_YEAR}.`)
    )
  }

  // The context's handlers call the latest render through a ref, so cells
  // re-render only when a figure, the focus or a flag changes.
  const handlers = {
    onCompareChange: (compare: CompareBase) => writes.patch({ compare }),
    onViewLine: (id: string) => openSheet({ mode: "view", id }, id),
    // A blank line opens under its section, cleared of any search that
    // would hide it, with its name field taking the keys.
    onAddLine: (section: SectionId) => {
      if (naming) writes.discardLine(naming)
      clearFilters()
      openRows([sectionRowId(section)], true)
      setNaming(writes.addLine(section))
    },
    // Named, the line opens its first open month for the forecast.
    onNameLine: (id: string, label: string) => {
      setNaming(null)
      writes.nameLine(id, label)
      requestAnimationFrame(() =>
        selectionRef.current?.focusCell(id, "m9", { edit: true })
      )
    },
    onDiscardLine: (id: string) => {
      setNaming(null)
      writes.discardLine(id)
    },
    onEditLine: (id: string) => openSheet({ mode: "edit", id }, id),
    onDuplicateLine: writes.duplicateLine,
    onResetLine: writes.resetLine,
    onRemoveLine: askRemove,
    onCopyRow: copyRow,
    onConfidenceChange: writes.changeConfidence,
  }
  const handlersRef = useRef(handlers)
  useLayoutEffect(() => {
    handlersRef.current = handlers
  })
  const stable = useMemo(
    () => ({
      onCompareChange: (compare: CompareBase) =>
        handlersRef.current.onCompareChange(compare),
      onViewLine: (id: string) => handlersRef.current.onViewLine(id),
      onAddLine: (section: SectionId) => handlersRef.current.onAddLine(section),
      onNameLine: (id: string, label: string) =>
        handlersRef.current.onNameLine(id, label),
      onDiscardLine: (id: string) => handlersRef.current.onDiscardLine(id),
      onEditLine: (id: string) => handlersRef.current.onEditLine(id),
      onDuplicateLine: (id: string) => handlersRef.current.onDuplicateLine(id),
      onResetLine: (id: string) => handlersRef.current.onResetLine(id),
      onRemoveLine: (id: string) => handlersRef.current.onRemoveLine(id),
      onCopyRow: (row: GridRow) => handlersRef.current.onCopyRow(row),
      onConfidenceChange: (id: string, confidence: Confidence) =>
        handlersRef.current.onConfidenceChange(id, confidence),
    }),
    []
  )
  const actions = useMemo<StatementActions>(
    () => ({
      ...stable,
      statement,
      compare: inputs.compare,
      tolerance: inputs.tolerance,
      flags: inputs.flags,
      focus: chartFocus,
      chart,
      onFocus: setFocus,
      pinnedMonth,
      onPinMonth: setPinnedMonth,
      naming,
    }),
    [stable, statement, inputs, chartFocus, chart, pinnedMonth, naming]
  )

  // No row opened it, or a search has since hidden that row: New Line,
  // which is always there, so focus is never left on the page.
  const restoreFocus = () => {
    const rowId = returnRowRef.current
    return (rowId ? actionsTrigger(rowId) : null) ?? newLineRef.current ?? true
  }

  const operating = statement.marginById.get("operating")

  const emptyMessage = failed ? (
    <StateMessage
      icon={UI_ICONS.error}
      title="Statement Did Not Load"
      description="The ledger feed timed out. Your forecast edits are safe."
      action={
        <Button
          type="button"
          variant="outline"
          className="text-foreground"
          onClick={() => setRetried(true)}
        >
          {UI_ICONS.reset}
          Retry
        </Button>
      }
    />
  ) : inputs.lines.length === 0 ? (
    <StateMessage
      icon={<IsoMark section="revenue" className="size-6" />}
      title="No Lines Yet"
      description="Add the first P&L line under a section to start the outlook."
      action={
        // With no rows there is no section button; the first line opens
        // under revenue, the statement's top.
        <Button type="button" onClick={() => handlers.onAddLine("revenue")}>
          {UI_ICONS.plus}
          Add Line
        </Button>
      }
    />
  ) : (
    <StateMessage
      icon={UI_ICONS.searchEmpty}
      title="No Matching Lines"
      description="Loosen a filter or clear the search."
      action={
        <Button
          type="button"
          variant="outline"
          className="text-foreground"
          onClick={clearFilters}
        >
          {UI_ICONS.clearFilter}
          Clear Filters
        </Button>
      }
    />
  )

  return (
    <StatementActionsContext.Provider value={actions}>
      <TooltipProvider delay={200}>
        <DataGrid
          table={table}
          recordCount={visible.length}
          emptyMessage={emptyMessage}
          isLoading={demo === "loading"}
          loadingMode="skeleton"
          onCellsChange={writes.handleCellsChange}
          onRowClick={(row: GridRow) => {
            if (row.level !== "filler") setFocus(row.id)
          }}
          onCellSelectionChange={handleSelectionChange}
          tableLayout={TABLE_LAYOUT}
          tableClassNames={TABLE_CLASS_NAMES}
        >
          {/* From md the block fills the canvas and the grid takes the height left. */}
          <Frame
            dense
            variant="default"
            spacing="default"
            className="w-full md:h-full md:min-h-0"
          >
            <StatementHeader
              searchRef={searchRef}
              search={searchQuery}
              onSearchChange={setSearchQuery}
              filterQuery={filterQuery}
              onFilterChange={setFilterQuery}
              dials={inputs}
              counts={statement.counts}
              onDialsChange={writes.patch}
              view={view}
              onViewChange={setView}
              onExpandAll={() => setExpanded(ALL_OPEN)}
              onCollapseAll={() => setExpanded({})}
              onReset={resetAll}
              lineCount={visible.length}
              onCsv={exportCsv}
              onCopyTable={() =>
                copyText(
                  tableOf()
                    .map((line) => line.join("\t"))
                    .join("\n"),
                  () =>
                    notify(
                      "Table copied",
                      `${visible.length} lines, ready to paste.`
                    )
                )
              }
              newLineRef={newLineRef}
              // No row opened it, so a cancelled form returns to the button.
              onNewLine={() => openSheet({ mode: "create" }, null)}
            />

            <FramePanel
              className={cn(
                "flex min-h-0 flex-1 flex-col p-0",
                TOTALS_AWAIT_LEGEND
              )}
            >
              <DataGridContainer className="flex min-h-0 flex-1 flex-col">
                <div
                  ref={gridRef}
                  data-prefill={mounted ? undefined : ""}
                  // The scroll area's own wrapper takes the height this cell is given.
                  className={cn(
                    SCROLLBARS,
                    SCROLL_FADE,
                    PREFILL,
                    "min-h-0 flex-1 md:*:h-full"
                  )}
                  onScrollCapture={onFadeScroll}
                  onPointerDownCapture={handlePressCapture}
                  onMouseDownCapture={handleParentPress}
                >
                  {/* Sideways only: the rows fade at the header and the totals
                      while more sit past them. */}
                  <DataGridScrollArea
                    orientation="horizontal"
                    className="h-160 md:h-full md:min-h-64 supports-[animation-timeline:scroll()]:[&_[data-slot=scroll-area-viewport]]:scroll-fade-x"
                  >
                    <DataGridTable
                      footerContent={
                        rows.length > 0 && operating ? (
                          <TotalsRow
                            table={table}
                            figures={operating}
                            stickyLabel={!isPhone}
                          />
                        ) : undefined
                      }
                    />
                  </DataGridScrollArea>
                </div>
                {/* Binds the keyboard, editor, clipboard and fill gestures. */}
                <DataGridCellSelection apiRef={selectionRef} />
              </DataGridContainer>
              <Separator className="relative -mt-px" />
              <GridLegend
                tolerance={inputs.tolerance}
                compare={inputs.compare}
              />
            </FramePanel>
          </Frame>
        </DataGrid>
      </TooltipProvider>

      <Detached state={overlays}>
        {({ sheetState, sheetOpen, pending, confirmOpen }) => {
          const sheetLineId = sheetLineIdOf(sheetState)
          return (
            <>
              <LineSheet
                state={sheetState}
                item={
                  sheetLineId
                    ? (statement.lineById.get(sheetLineId) ?? null)
                    : null
                }
                compare={inputs.compare}
                tolerance={inputs.tolerance}
                open={sheetOpen}
                onOpenChange={(open) => overlays.set({ sheetOpen: open })}
                onEdit={(id) =>
                  overlays.set({ sheetState: { mode: "edit", id } })
                }
                onRemove={askRemove}
                onSave={saveLine}
                onConfidenceChange={writes.changeConfidence}
                onAddNote={writes.addNote}
                onRemoveNote={writes.removeNote}
                finalFocus={restoreFocus}
              />

              <AlertDialog
                open={confirmOpen}
                onOpenChange={(open) => overlays.set({ confirmOpen: open })}
              >
                <AlertDialogContent
                  size="sm"
                  className={CRISP_CENTER}
                  finalFocus={restoreFocus}
                >
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove Line?</AlertDialogTitle>
                    <AlertDialogDescription>
                      <span className="font-medium text-foreground">
                        {pending ? writes.lineLabel(pending) : ""}
                      </span>{" "}
                      leaves every month, its section total and the margins
                      below it. You can undo it straight after.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={confirmRemove}
                    >
                      Remove Line
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          )
        }}
      </Detached>
    </StatementActionsContext.Provider>
  )
}
