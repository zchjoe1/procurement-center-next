"use client"

/**
 * Store P&L: a header band with the toolbar or selection bar, region
 * scorecards, a paginated grid with a filter row and totals, or the same stores
 * as a geography tree, plus a sheet and a confirm.
 */
// Reads live table instances, which React Compiler cannot track.
"use no memo"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  dataGridFeatures,
  DataGrid as ReuiDataGrid,
} from "@/components/reui/data-grid/data-grid"
import { type DataGridI18nOverrides } from "@/components/reui/data-grid/data-grid-i18n"
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import {
  useTable,
  type ColumnOrderState,
  type ColumnPinningState,
  type ColumnVisibilityState,
  type ExpandedState,
  type OnChangeFn,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table"
import { cn } from "cn"
import { toast } from "sonner"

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

import {
  columns,
  DEFAULT_COLUMN_VISIBILITY,
  seatVsPair,
  tieVsPair,
  TREE_COLUMN_VISIBILITY,
  TREE_COLUMNS,
  TREE_HIDDEN_COLUMN_IDS,
} from "./columns"
import { COLUMN_TREE } from "./columns-menu"
import {
  draftOf,
  foldText,
  FY_LABEL,
  FY_RANGE,
  NEW_STORE_OPENING,
  TOAST_ERROR_ICON,
  TOAST_SUCCESS_ICON,
  type StoreStatus,
} from "./data"
import { DeleteStoresDialog, type PendingDelete } from "./delete-stores-dialog"
import { FilterRowContext } from "./filter-row"
import { DEPTH_OPTIONS, EXPAND_ALL, GridToolbar } from "./grid-toolbar"
import { UI_ICONS } from "./icons"
import { KpiBand } from "./kpi-band"
import { SelectionBar } from "./selection-bar"
import {
  DEFAULT_GRID_SETTINGS,
  type GridSettings,
  type GridView,
} from "./settings-menu"
import {
  GridScaleProvider,
  STATUS_ACTION,
  StoreActionsProvider,
  type GridScale,
  type StoreActions,
} from "./store-cells"
import {
  costSharesOf,
  enrichStores,
  formatBandsOf,
  formatInteger,
  scaleOf,
  storesLabel,
  type StoreRecord,
} from "./store-metrics"
import {
  ancestorIdsOf,
  buildGeoTree,
  countActiveFilters,
  EMPTY_FILTERS,
  filterStores,
  GLOBAL_ID,
  isNodeRow,
  isRangeActive,
  levelExpandedState,
  nodesAt,
  queryStores,
  regionCardsOf,
  rollupOf,
  storeOrderOf,
  type GridFilters,
  type GridRow,
  type Range,
  type RangeId,
  type RegionFilter,
} from "./store-query"
import { useStoreRecords } from "./store-records"
import {
  StoreSheet,
  type StoreSheetActions,
  type StoreSheetState,
} from "./store-sheet"
import { TOTALS_BAND, TotalsRow } from "./totals-row"
import { BAR_TOKENS, DotSeparator } from "./value-faces"

const UNDO_TOAST_MS = 8000
const PAGE_SIZES = [10, 25, 50]

/** Module scope: the grid keys its context on these labels' identity. */
const FLAT_I18N = {
  labels: {
    paginationInfo: ({ from, to, count }) =>
      `${formatInteger(from)} - ${formatInteger(to)} of ${storesLabel(count)}`,
  },
} satisfies DataGridI18nOverrides

/** An ordering lock, not an affordance: Move never walks past the gutters. */
const CONTROL_COLUMN_PINNING: ColumnPinningState = {
  start: ["select"],
  end: ["actions"],
}

const PINNED_COLUMN_IDS = new Set([
  ...(CONTROL_COLUMN_PINNING.start ?? []),
  ...(CONTROL_COLUMN_PINNING.end ?? []),
])

const EDGE_CELLS = {
  edgeCell:
    "first:ps-(--frame-panel-header-px) last:pe-(--frame-panel-header-px)",
  footer: TOTALS_BAND,
}

/** A place's row toggles on click; a store row keeps the plain cursor. */
const TREE_CLASSES = {
  ...EDGE_CELLS,
  bodyRow: "[&:not([data-row-id^='geo-'])]:cursor-auto",
}

/** The tree opens on Global with its markets showing. */
const DEFAULT_TREE_EXPANDED: ExpandedState = { [GLOBAL_ID]: true }

/** Open place ids, sorted, so two expanded states compare as text. */
const signatureOf = (expanded: Record<string, boolean>, ids: Set<string>) =>
  Object.keys(expanded)
    .filter((id) => expanded[id] && ids.has(id))
    .sort()
    .join(" ")

const HIDEABLE_COLUMN_IDS = COLUMN_TREE.flatMap(
  (group) => group.children?.map((child) => child.value) ?? []
)

function statusToastOf(from: StoreStatus, to: StoreStatus) {
  if (to === "Refit") return "Refit started"
  if (to === "Pre-opening") return "Store set to pre-opening"
  return from === "Pre-opening" ? "Store opened" : "Store reopened"
}

/** The first free "<name> Copy", "<name> Copy 2"... so names stay unique. */
function copyNameOf(name: string, names: Set<string>) {
  const base = `${name.slice(0, 33)} Copy`
  let candidate = base
  for (let n = 2; names.has(foldText(candidate)); n += 1)
    candidate = `${base} ${n}`
  return candidate
}

const rowTriggerOf = (id: string | null | undefined) =>
  id ? document.querySelector<HTMLElement>(`[data-row-actions="${id}"]`) : null

/** The first row trigger past `row` in one direction. */
function nearestTriggerOf(
  row: Element | null | undefined,
  way: "nextElementSibling" | "previousElementSibling"
) {
  for (let el = row?.[way]; el; el = el[way]) {
    const trigger = el.querySelector<HTMLElement>("[data-row-actions]")
    if (trigger) return trigger
  }
  return null
}

/** One toast shape for every write: success icon, and Undo when it can. The
 *  toast takes pointer events back, so Undo works over the open modal sheet. */
function notify(title: string, description: string, undo?: () => void) {
  toast.success(title, {
    icon: TOAST_SUCCESS_ICON,
    className: "pointer-events-auto",
    description,
    duration: undo ? UNDO_TOAST_MS : undefined,
    action: undo ? { label: "Undo", onClick: undo } : undefined,
  })
}

export function DataGridView() {
  const records = useStoreRecords()
  const { create, update, setStatus, remove } = records

  const [searchQuery, setSearchQuery] = useState("")
  const [region, setRegion] = useState<RegionFilter>("all")
  const [filters, setFilters] = useState<GridFilters>(EMPTY_FILTERS)
  // Closed by default: the filter line would take the page past its 900px
  // preview; the Filters toggle in the header band opens it.
  const [filterOpen, setFilterOpen] = useState(false)
  const [sorting, setSorting] = useState<SortingState>([
    { id: "sales", desc: true },
  ])
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZES[0],
  })
  const [columnVisibility, setColumnVisibility] =
    useState<ColumnVisibilityState>(DEFAULT_COLUMN_VISIBILITY)
  const [columnOrder, setColumnOrder] = useState<ColumnOrderState>([])
  const [columnPinning, setColumnPinning] = useState<ColumnPinningState>(
    CONTROL_COLUMN_PINNING
  )
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [expanded, setExpanded] = useState<ExpandedState>({})
  const [settings, setSettings] = useState<GridSettings>(DEFAULT_GRID_SETTINGS)

  // The sheet mounts closed; its state is kept after close for the exit.
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetState, setSheetState] = useState<StoreSheetState | null>(null)
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  // A created or duplicated row: the grid pages to it on the next render.
  const [revealId, setRevealId] = useState<string | null>(null)

  const searchRef = useRef<HTMLInputElement>(null)
  const nameFilterRef = useRef<HTMLInputElement>(null)
  const originRef = useRef<HTMLElement | null>(null)
  // A delete that starts in the sheet closes it first; the dialog owns focus.
  const deletingRef = useRef(false)
  // Set when a selection-bar action closes the bar, so focus lands on search.
  const restoreFocusRef = useRef(false)
  // The last created or duplicated row, and one the row menu should focus.
  const revealedRef = useRef<string | null>(null)
  const focusRowRef = useRef<string | null>(null)

  // Derived once per write: ranks and heat steps span every store, so neither
  // search nor paging re-tints a cell or renumbers a rank.
  const enriched = useMemo(() => enrichStores(records.rows), [records.rows])
  const recordsById = useMemo(
    () => new Map(enriched.map((store) => [store.id, store])),
    [enriched]
  )
  const names = useMemo(
    () => new Set(records.rows.map((store) => foldText(store.name))),
    [records.rows]
  )
  const gridScale = useMemo<GridScale>(() => {
    // Each level tints against its own places across every store.
    const full = buildGeoTree(enriched, [])
    const scaleAt = (level: "country" | "subregion" | "state") =>
      scaleOf(nodesAt(full, level).map((node) => node.rollup))
    return {
      stores: scaleOf(enriched),
      levels: {
        country: scaleAt("country"),
        subregion: scaleAt("subregion"),
        state: scaleAt("state"),
      },
      count: enriched.length,
    }
  }, [enriched])

  // Search and column filters before the region, which the scorecards read;
  // keyed by the ids kept, so an idle slider step hands the grid the same rows.
  const matchedIds = useMemo(
    () =>
      filterStores(enriched, searchQuery, filters)
        .map((store) => store.id)
        .join(" "),
    [enriched, searchQuery, filters]
  )
  const matched = useMemo(
    () =>
      matchedIds
        ? matchedIds.split(" ").flatMap((id) => recordsById.get(id) ?? [])
        : [],
    [matchedIds, recordsById]
  )
  const cards = useMemo(() => regionCardsOf(matched), [matched])
  const filtered = useMemo(
    () => queryStores({ rows: matched, region, sorting }),
    [matched, region, sorting]
  )
  const rollup = useMemo(() => rollupOf(filtered), [filtered])
  const tree = settings.view === "tree"
  // One pass per query change; the flat view never builds it.
  const geoTree = useMemo(
    () => (tree ? buildGeoTree(filtered, sorting) : []),
    [tree, filtered, sorting]
  )
  const data: GridRow[] = tree ? geoTree : filtered
  // The sheet's record navigator walks the stores in the order the grid shows.
  const order = useMemo(
    () => (tree ? storeOrderOf(geoTree) : filtered.map((store) => store.id)),
    [tree, geoTree, filtered]
  )
  const groupShares = useMemo(() => costSharesOf(enriched), [enriched])
  const bands = useMemo(() => formatBandsOf(enriched), [enriched])

  // A new query opens the whole tree, so every match shows with its path;
  // clearing it goes back to the markets.
  const queryActive =
    searchQuery.trim() !== "" || countActiveFilters(filters) > 0
  const [appliedQuery, setAppliedQuery] = useState({ searchQuery, filters })
  if (
    appliedQuery.searchQuery !== searchQuery ||
    appliedQuery.filters !== filters
  ) {
    setAppliedQuery({ searchQuery, filters })
    if (tree) setExpanded(queryActive ? true : DEFAULT_TREE_EXPANDED)
  }

  // The depth preset the tree matches, or null after a hand toggle.
  const depthLevel = useMemo(() => {
    if (!tree) return null
    if (expanded === true) return EXPAND_ALL
    const ids = new Set(Object.keys(levelExpandedState(geoTree, EXPAND_ALL)))
    const current = signatureOf(expanded, ids)
    const match = DEPTH_OPTIONS.find(
      (option) =>
        signatureOf(levelExpandedState(geoTree, option.level), ids) === current
    )
    return match ? match.level : null
  }, [tree, expanded, geoTree])

  const pageCount = Math.max(1, Math.ceil(data.length / pagination.pageSize))
  // A delete or a narrower filter can strand the page index past the end.
  const safePagination =
    pagination.pageIndex < pageCount
      ? pagination
      : { ...pagination, pageIndex: pageCount - 1 }

  if (revealId) {
    const index = order.indexOf(revealId)
    const hidden =
      index < 0 &&
      recordsById.has(revealId) &&
      (searchQuery !== "" || region !== "all" || filters !== EMPTY_FILTERS)
    if (hidden) {
      // A filter hides the new row: clear it and page to the row next pass.
      setSearchQuery("")
      setRegion("all")
      setFilters(EMPTY_FILTERS)
      setRowSelection({})
    } else {
      setRevealId(null)
      if (tree) {
        // The tree has one page: open the row's path, over any reset a
        // cleared query queued this pass.
        const store = recordsById.get(revealId)
        const path = store && index >= 0 ? ancestorIdsOf(store) : []
        if (path.length > 0)
          setExpanded((current) =>
            current === true || path.every((id) => current[id])
              ? current
              : {
                  ...current,
                  ...Object.fromEntries(path.map((id) => [id, true])),
                }
          )
      } else {
        const pageIndex =
          index >= 0 ? Math.floor(index / pagination.pageSize) : -1
        if (pageIndex >= 0 && pageIndex !== pagination.pageIndex)
          setPagination({ ...pagination, pageIndex })
      }
    }
  }

  const resetPage = useCallback(
    () =>
      setPagination((current) =>
        current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }
      ),
    []
  )

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchQuery(value)
      setRowSelection({})
      resetPage()
    },
    [resetPage]
  )

  const handleRegionChange = useCallback(
    (next: RegionFilter) => {
      setRegion(next)
      setRowSelection({})
      resetPage()
    },
    [resetPage]
  )

  // Every query control at once: the empty state's way back to all rows.
  const handleResetQuery = useCallback(() => {
    setSearchQuery("")
    setRegion("all")
    setFilters(EMPTY_FILTERS)
    setRowSelection({})
    resetPage()
    searchRef.current?.focus()
  }, [resetPage])

  // ── Filter row ──

  // Keeps the empty selection's identity, so a slider drag adds no work.
  const clearSelection = useCallback(
    () =>
      setRowSelection((current) =>
        Object.keys(current).length > 0 ? {} : current
      ),
    []
  )

  const handleFiltersChange = useCallback(
    (patch: Partial<Omit<GridFilters, "ranges">>) => {
      setFilters((current) => ({ ...current, ...patch }))
      clearSelection()
      resetPage()
    },
    [clearSelection, resetPage]
  )

  const handleRangeChange = useCallback(
    (id: RangeId, range: Range | null) => {
      setFilters((current) => {
        const ranges = { ...current.ranges }
        if (range && isRangeActive(id, range)) ranges[id] = range
        else delete ranges[id]
        return { ...current, ranges }
      })
      clearSelection()
      resetPage()
    },
    [clearSelection, resetPage]
  )

  // The Region column filters through the scorecards' region, so it counts
  // and clears with the row only while that column shows.
  const regionInRow = columnVisibility.region !== false
  const activeFilterCount =
    countActiveFilters(filters) + (regionInRow && region !== "all" ? 1 : 0)

  const handleClearColumnFilters = useCallback(() => {
    setFilters(EMPTY_FILTERS)
    if (regionInRow) setRegion("all")
    clearSelection()
    resetPage()
  }, [regionInRow, clearSelection, resetPage])

  const groupMargin = useMemo(() => rollupOf(enriched).margin, [enriched])
  const rangeContext = useMemo(() => ({ groupMargin }), [groupMargin])
  const dense = settings.density === "compact"

  const filterRow = useMemo(
    () => ({
      open: filterOpen,
      dense,
      filters,
      region,
      resultCount: filtered.length,
      activeCount: activeFilterCount,
      rangeContext,
      setFilters: handleFiltersChange,
      setRange: handleRangeChange,
      setRegion: handleRegionChange,
      clearAll: handleClearColumnFilters,
      nameInputRef: nameFilterRef,
    }),
    [
      filterOpen,
      dense,
      filters,
      region,
      filtered.length,
      activeFilterCount,
      rangeContext,
      handleFiltersChange,
      handleRangeChange,
      handleRegionChange,
      handleClearColumnFilters,
    ]
  )

  const handleSortingChange = useCallback<OnChangeFn<SortingState>>(
    (updater) => {
      setSorting(updater)
      resetPage()
    },
    [resetPage]
  )

  // The flat view's rank columns, put back when the tree hands over.
  const flatColumnsRef = useRef<ColumnVisibilityState | null>(null)

  const handleViewChange = (view: GridView) => {
    setSettings((current) => ({ ...current, view }))
    if (view === "tree") {
      flatColumnsRef.current = Object.fromEntries(
        TREE_HIDDEN_COLUMN_IDS.map((id) => [id, columnVisibility[id] !== false])
      )
      setColumnVisibility({
        ...columnVisibility,
        ...Object.fromEntries(TREE_HIDDEN_COLUMN_IDS.map((id) => [id, false])),
      })
      // The tree opens on its markets, or whole while a query narrows it.
      setExpanded(queryActive ? true : DEFAULT_TREE_EXPANDED)
    } else if (flatColumnsRef.current) {
      setColumnVisibility({ ...columnVisibility, ...flatColumnsRef.current })
    }
    resetPage()
  }

  const handleDepthChange = (level: number) =>
    setExpanded(
      level === EXPAND_ALL ? true : levelExpandedState(geoTree, level)
    )

  const visibleColumns = HIDEABLE_COLUMN_IDS.filter(
    (id) => columnVisibility[id] !== false
  )

  // Any visibility change drops the filters of the columns it hides, so none
  // shapes rows out of sight; the region stays, the scorecards still show it.
  const handleColumnVisibilityChange: OnChangeFn<ColumnVisibilityState> = (
    updater
  ) => {
    const visibility = tieVsPair(
      typeof updater === "function" ? updater(columnVisibility) : updater
    )
    setColumnVisibility(visibility)
    const hidden = (id: string) => visibility[id] === false
    const next: GridFilters = {
      ...filters,
      status: hidden("status") ? null : filters.status,
      manager: hidden("manager") ? null : filters.manager,
      format: hidden("format") ? null : filters.format,
      ranges: Object.fromEntries(
        Object.entries(filters.ranges).filter(([id]) => !hidden(id))
      ),
    }
    if (countActiveFilters(next) !== countActiveFilters(filters)) {
      setFilters(next)
      resetPage()
    }
  }

  const handleColumnOrderChange: OnChangeFn<ColumnOrderState> = (updater) => {
    const next = typeof updater === "function" ? updater(columnOrder) : updater
    setColumnOrder(
      seatVsPair(
        columnOrder,
        next,
        (id) => columnVisibility[id] !== false && !PINNED_COLUMN_IDS.has(id)
      )
    )
  }

  const handleVisibleColumnsChange = (ids: string[]) => {
    const shown = new Set(ids)
    handleColumnVisibilityChange(
      Object.fromEntries(HIDEABLE_COLUMN_IDS.map((id) => [id, shown.has(id)]))
    )
  }

  // ── Sheet and delete flow ──

  const openSheet = useCallback(
    (state: StoreSheetState, origin: HTMLElement | null) => {
      originRef.current = origin
      setSheetState(state)
      setSheetOpen(true)
    },
    []
  )

  // Read through a ref so requestDelete, and the row context, stay stable.
  const sheetOpenRef = useRef(sheetOpen)
  useEffect(() => {
    sheetOpenRef.current = sheetOpen
  }, [sheetOpen])

  const requestDelete = useCallback(
    (ids: string[], name: string | null, origin: HTMLElement | null) => {
      // A row delete takes its own trigger: the nearest store row's trigger,
      // else search, takes focus.
      const row = origin?.closest("tr")
      const neighbour =
        nearestTriggerOf(row, "nextElementSibling") ??
        nearestTriggerOf(row, "previousElementSibling")
      const fallback = () => neighbour ?? searchRef.current
      setPendingDelete({ ids, name, origin, fallback })
      if (sheetOpenRef.current) {
        deletingRef.current = true
        setSheetOpen(false)
      }
      setDeleteOpen(true)
    },
    []
  )

  const handleConfirmDelete = () => {
    if (!pendingDelete) return
    const { removed, undo } = remove(pendingDelete.ids)
    const deleted = new Set(pendingDelete.ids)
    setRowSelection((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([id]) => !deleted.has(id))
      )
    )
    setDeleteOpen(false)
    notify(
      removed.length === 1 ? "Store deleted" : "Stores deleted",
      removed.length === 1
        ? removed[0].name
        : `${storesLabel(removed.length)} removed.`,
      undo
    )
  }

  const changeStatus = useCallback(
    (store: StoreRecord, next: StoreStatus) => {
      const { undo } = setStatus([store.id], next)
      notify(statusToastOf(store.status, next), store.name, undo)
    },
    [setStatus]
  )

  // Read through a ref so duplicate keeps one identity across writes.
  const namesRef = useRef(names)
  useEffect(() => {
    namesRef.current = names
  }, [names])

  const duplicate = useCallback(
    (store: StoreRecord) => {
      // The copy opens after FY26, so the source's FY26 plan stays behind.
      const { store: copy, undo } = create({
        ...draftOf(store),
        name: copyNameOf(store.name, namesRef.current),
        status: "Pre-opening",
        openingDate: NEW_STORE_OPENING,
        plan: "",
      })
      setRevealId(copy.id)
      revealedRef.current = copy.id
      // The reveal pages away from the row menu's trigger; focus follows the copy.
      if (!sheetOpenRef.current) focusRowRef.current = copy.id
      notify("Store duplicated", copy.name, undo)
    },
    [create]
  )

  // After the commit, so the revealed row's trigger is on the page.
  useEffect(() => {
    const id = focusRowRef.current
    if (!id) return
    focusRowRef.current = null
    rowTriggerOf(id)?.focus()
  })

  const copyId = useCallback((id: string) => {
    const failed = () => {
      toast.error("Could not copy the ID", {
        icon: TOAST_ERROR_ICON,
        className: "pointer-events-auto",
        description: id,
      })
    }
    if (!navigator.clipboard) {
      failed()
      return
    }
    navigator.clipboard
      .writeText(id)
      .then(() => notify("Store ID copied", id), failed)
  }, [])

  // Stable for the session, so the row context never re-renders a cell.
  const rowActions = useMemo<StoreActions>(
    () => ({
      openDetails: (id, origin) => openSheet({ mode: "view", id }, origin),
      openEdit: (id, origin) => openSheet({ mode: "edit", id }, origin),
      setStatus: changeStatus,
      duplicate,
      copyId,
      requestDelete: (store, origin) =>
        requestDelete([store.id], store.name, origin),
    }),
    [openSheet, changeStatus, duplicate, copyId, requestDelete]
  )

  const sheetActions: StoreSheetActions = {
    onEdit: (store) => setSheetState({ mode: "edit", id: store.id }),
    onCancelEdit: (store) => setSheetState({ mode: "view", id: store.id }),
    onCreate: (draft) => {
      const { store, undo } = create(draft)
      setSheetState({ mode: "view", id: store.id })
      setRevealId(store.id)
      revealedRef.current = store.id
      notify("Store created", store.name, undo)
    },
    onSave: (store, draft) => {
      const result = update(store.id, draft)
      if (!result) return
      setSheetState({ mode: "view", id: store.id })
      // A move to another place reveals the store where it now sits.
      if (ancestorIdsOf(result.store).join() !== ancestorIdsOf(store).join()) {
        setRevealId(store.id)
        revealedRef.current = store.id
      }
      notify("Store updated", result.store.name, result.undo)
    },
    onSetStatus: (store) =>
      changeStatus(store, STATUS_ACTION[store.status].next),
    onDuplicate: duplicate,
    onExport: (store) =>
      notify("Export queued", `${store.name}, ${FY_LABEL} P&L.`),
    onDelete: (store) =>
      requestDelete([store.id], store.name, originRef.current),
    onOpenStore: (id) => setSheetState({ mode: "view", id }),
  }

  const liveSheetStore =
    sheetState && sheetState.mode !== "create"
      ? (recordsById.get(sheetState.id) ?? null)
      : null
  // The last record shown, so the sheet keeps its content through the exit.
  const [shownStore, setShownStore] = useState<StoreRecord | null>(null)
  if (liveSheetStore && liveSheetStore !== shownStore)
    setShownStore(liveSheetStore)
  // An undo can take the open record away: close rather than show a blank.
  if (sheetOpen && sheetState?.mode !== "create" && !liveSheetStore)
    setSheetOpen(false)
  const sheetStore =
    sheetState?.mode === "create" ? null : (liveSheetStore ?? shownStore)

  // ── Table ──

  const table = useTable({
    features: dataGridFeatures,
    // The query already sorts the full set; TanStack only slices the page.
    manualSorting: true,
    autoResetPageIndex: false,
    // Expansion and cell selection stay put across edits: a reset per write
    // would add a render and fold the branch the user just opened.
    autoResetExpanded: false,
    autoResetCellSelection: false,
    // Pages count top rows: the tree's one root keeps every branch on page 1.
    paginateExpandedRows: false,
    pageCount,
    columns: tree ? TREE_COLUMNS : columns,
    data,
    getRowId: (row) => row.id,
    getSubRows: (row) => (isNodeRow(row) ? row.subRows : undefined),
    getRowCanExpand: (row) => isNodeRow(row.original),
    state: {
      sorting,
      pagination: safePagination,
      columnVisibility,
      columnOrder,
      columnPinning,
      rowSelection,
      expanded,
    },
    enableRowSelection: (row) => !isNodeRow(row.original),
    onSortingChange: handleSortingChange,
    onPaginationChange: setPagination,
    onColumnVisibilityChange: handleColumnVisibilityChange,
    onColumnOrderChange: handleColumnOrderChange,
    onColumnPinningChange: setColumnPinning,
    onRowSelectionChange: setRowSelection,
    onExpandedChange: setExpanded,
  })

  const handleResetColumns = () => {
    handleColumnVisibilityChange(
      tree ? TREE_COLUMN_VISIBILITY : DEFAULT_COLUMN_VISIBILITY
    )
    setColumnOrder([])
    table.resetColumnSizing()
    notify("Columns reset", "The default columns, order and widths are back.")
  }

  // Selection spans pages and groups, so the bar reads the ids, not the page.
  const selected = filtered.filter((store) => rowSelection[store.id])
  const hasSelection = selected.length > 0
  const selectedSales = selected.reduce(
    (total, store) => total + store.sales,
    0
  )
  const refittable = selected.filter((store) => store.status === "Trading")

  useEffect(() => {
    if (hasSelection || !restoreFocusRef.current) return
    restoreFocusRef.current = false
    searchRef.current?.focus()
  }, [hasSelection])

  const handleRefitSelected = () => {
    const { changed, undo } = setStatus(
      refittable.map((store) => store.id),
      "Refit"
    )
    restoreFocusRef.current = true
    setRowSelection({})
    notify("Refit started", `${storesLabel(changed.length)} in refit.`, undo)
  }

  const handleExportSelected = () => {
    restoreFocusRef.current = true
    setRowSelection({})
    notify("Export queued", `${storesLabel(selected.length)}, ${FY_LABEL} P&L.`)
  }

  const markets = new Set(records.rows.map((store) => store.market)).size

  const handleExportView = () =>
    notify(
      "Export queued",
      `${storesLabel(filtered.length)} in view, ${FY_LABEL} P&L.`
    )

  return (
    <TooltipProvider>
      <StoreActionsProvider value={rowActions}>
        <GridScaleProvider value={gridScale}>
          <FilterRowContext.Provider value={filterRow}>
            <ReuiDataGrid
              table={table}
              recordCount={data.length}
              emptyMessage={
                <Empty className="py-8">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      {UI_ICONS.searchEmpty}
                    </EmptyMedia>
                    {/* The grid's empty cell mutes its text; the title takes
                      its weight back. */}
                    <EmptyTitle className="text-foreground">
                      No Stores Match
                    </EmptyTitle>
                    <EmptyDescription>
                      Loosen a filter or clear the search.
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleResetQuery}
                    >
                      {UI_ICONS.reset}
                      Reset Filters
                    </Button>
                  </EmptyContent>
                </Empty>
              }
              i18n={FLAT_I18N}
              getRowStatus={(row) =>
                isNodeRow(row) ? undefined : records.marks[row.id]
              }
              onRowClick={
                tree
                  ? (row) => {
                      if (isNodeRow(row))
                        table.getRow(row.id, true).toggleExpanded()
                    }
                  : undefined
              }
              tableLayout={{
                dense,
                cellBorder: settings.columnLines,
                stripped: settings.rowStripes,
                columnsResizable: settings.resizable,
                columnsMovable: settings.movable,
                // Off on purpose: the pinning state is an ordering lock only.
                columnsPinnable: false,
                headerSticky: true,
                columnsVisibility: true,
              }}
              tableClassNames={tree ? TREE_CLASSES : EDGE_CELLS}
            >
              <Frame
                dense
                variant="default"
                spacing="default"
                className={cn(
                  "@container/grid w-full",
                  BAR_TOKENS,
                  // The leaf spacer plus the toggle's own 8px make the toggle's width.
                  dense
                    ? "[--grid-cell-px:--spacing(2)] [--tree-leaf-pad:--spacing(4)]"
                    : "[--grid-cell-px:--spacing(3)] [--tree-leaf-pad:--spacing(5)]"
                )}
              >
                <FrameHeader className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  <div className="flex min-w-0 flex-col gap-px">
                    <FrameTitle>Store P&L</FrameTitle>
                    <FrameDescription className="flex flex-wrap items-center gap-x-1.5 text-xs">
                      <span className="tabular-nums">
                        {storesLabel(records.rows.length)}
                      </span>
                      <DotSeparator />
                      <span className="tabular-nums">{markets} markets</span>
                      {/* Narrow headers drop the range: the line stays on one row. */}
                      <span className="contents @max-6xl/grid:hidden">
                        <DotSeparator />
                        <span>
                          {FY_LABEL}, {FY_RANGE}
                        </span>
                      </span>
                    </FrameDescription>
                  </div>
                  {/* One cell for both bars: the selection bar lays over the
                    toolbar, so the band and the rows never shift. */}
                  <div className="grid min-w-0 *:col-start-1 *:row-start-1 max-sm:w-full">
                    <GridToolbar
                      concealed={hasSelection}
                      searchRef={searchRef}
                      searchQuery={searchQuery}
                      onSearchChange={handleSearchChange}
                      filterOpen={filterOpen}
                      onFilterOpenChange={setFilterOpen}
                      activeFilterCount={activeFilterCount}
                      visibleColumns={visibleColumns}
                      onVisibleColumnsChange={handleVisibleColumnsChange}
                      settings={settings}
                      onSettingsChange={(patch) =>
                        setSettings((current) => ({ ...current, ...patch }))
                      }
                      onViewChange={handleViewChange}
                      depth={
                        tree
                          ? {
                              level: depthLevel,
                              onLevelChange: handleDepthChange,
                              disabled: geoTree.length === 0,
                            }
                          : null
                      }
                      onResetColumns={handleResetColumns}
                      onExport={handleExportView}
                      onCreate={(origin) =>
                        openSheet({ mode: "create" }, origin)
                      }
                    />
                    {hasSelection ? (
                      <SelectionBar
                        count={selected.length}
                        sales={selectedSales}
                        refittable={refittable.length}
                        onRefit={handleRefitSelected}
                        onExport={handleExportSelected}
                        onDelete={(origin) =>
                          requestDelete(
                            selected.map((store) => store.id),
                            selected.length === 1 ? selected[0].name : null,
                            origin
                          )
                        }
                        onClear={() => {
                          restoreFocusRef.current = true
                          setRowSelection({})
                        }}
                      />
                    ) : null}
                  </div>
                </FrameHeader>

                <FramePanel className="p-0">
                  <KpiBand
                    cards={cards}
                    region={region}
                    onRegionChange={handleRegionChange}
                  />
                  <DataGridScrollArea>
                    <DataGridTable
                      footerContent={
                        // In the tree, Global is the total and leads it.
                        !tree && filtered.length > 0 ? (
                          <TotalsRow table={table} rollup={rollup} />
                        ) : undefined
                      }
                    />
                  </DataGridScrollArea>
                  {/* One root holds the whole tree: there is no page to turn. */}
                  {tree ? null : (
                    <>
                      <Separator />
                      <FrameFooter>
                        <DataGridPagination sizes={PAGE_SIZES} />
                      </FrameFooter>
                    </>
                  )}
                </FramePanel>
              </Frame>
            </ReuiDataGrid>
          </FilterRowContext.Provider>

          <StoreSheet
            state={sheetState}
            store={sheetStore}
            stores={enriched}
            order={order}
            groupShares={groupShares}
            bands={bands}
            names={names}
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            returnFocus={() => {
              if (deletingRef.current) {
                deletingRef.current = false
                return false
              }
              // A reveal can page the origin away: its row, the new row, then search.
              const origin = originRef.current
              if (origin?.isConnected) return origin
              const id = sheetState?.mode === "create" ? null : sheetState?.id
              return (
                rowTriggerOf(id) ??
                rowTriggerOf(revealedRef.current) ??
                searchRef.current ??
                true
              )
            }}
            actions={sheetActions}
          />

          <DeleteStoresDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            pending={pendingDelete}
            onConfirm={handleConfirmDelete}
          />
        </GridScaleProvider>
      </StoreActionsProvider>
    </TooltipProvider>
  )
}