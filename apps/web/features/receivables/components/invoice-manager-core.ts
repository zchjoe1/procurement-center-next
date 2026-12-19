import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import {
  useTable,
  type ColumnVisibilityState,
  type ExpandedState,
  type PaginationState,
  type RowSelectionState,
} from "@tanstack/react-table"

import { useDetachedState } from "@/hooks/use-detached-state"
import { useGridScrollFade } from "@/hooks/use-grid-scroll-fade"
import { useMounted } from "@/hooks/use-mounted"

import { COLUMNS } from "./columns"
import { type GridFacts } from "./invoice-cells"
import { type OwnerId } from "./data"
import { useDemoState } from "./demo-state"
import {
  buildRows,
  matchesSearch,
  matchesStatus,
  orderInvoices,
  ownerBooksOf,
  STATUS_FILTERS,
  totalsOf,
  type GroupBy,
  type StatusFilter,
} from "./invoice-groups"
import { isOpen, nextStepOf, type NextStep } from "./invoice-math"
import { useInvoiceStore } from "./invoice-store"
import type { Zoom } from "./timeline"
import { DEMO_STATES, NO_OVERLAYS, PAGE_SIZES } from "./invoice-manager-shared"

export function useManagerCore() {
  const store = useInvoiceStore()
  const demo = useDemoState(DEMO_STATES)
  const mounted = useMounted()
  const panelRef = useRef<HTMLDivElement>(null)
  const { onScrollCapture: onFadeScroll } = useGridScrollFade(panelRef)
  const [retried, setRetried] = useState(false)
  const failed = demo === "error" && !retried

  const [status, setStatus] = useState<StatusFilter>("all")
  const [groupBy, setGroupBy] = useState<GroupBy>("next")
  const [owners, setOwners] = useState<OwnerId[]>([])
  const [zoom, setZoom] = useState<Zoom>("quarter")
  const [searchQuery, setSearchQuery] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZES[0],
  })
  // Every group starts open; a fold is kept while paging.
  const [expanded, setExpanded] = useState<ExpandedState>(true)
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [columnVisibility, setColumnVisibility] =
    useState<ColumnVisibilityState>({})

  const overlays = useDetachedState(NO_OVERLAYS)
  // A created or moved invoice: the grid shows its status and page next render.
  const [revealId, setRevealId] = useState<string | null>(null)

  const searchRef = useRef<HTMLInputElement>(null)
  const originRef = useRef<HTMLElement | null>(null)
  // A dialog that starts in the sheet closes it first; the dialog owns focus.
  const steppingAsideRef = useRef(false)
  const reopenSheetRef = useRef(false)
  // Set when a bar action closes the bar, so focus lands on search.
  const restoreFocusRef = useRef(false)
  // The actions read the newest store through a ref, so they stay stable.
  const storeRef = useRef(store)
  useEffect(() => {
    storeRef.current = store
  })

  // ⌘K or Ctrl+K jumps to search from anywhere on the page.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey))
        return
      event.preventDefault()
      searchRef.current?.focus()
      searchRef.current?.select()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // ── Derived ──

  // The empty demo starts from nothing; an invoice made there still shows.
  const invoices = useMemo(() => {
    if (failed) return []
    if (demo !== "empty") return store.invoices
    return store.invoices.filter((invoice) => store.marks[invoice.id] === "new")
  }, [failed, demo, store.invoices, store.marks])

  const steps = useMemo(
    () =>
      new Map<string, NextStep>(
        invoices.map((invoice) => [invoice.id, nextStepOf(invoice, invoices)])
      ),
    [invoices]
  )

  const query = searchQuery.trim().toLowerCase()
  // Search and owners narrow everything; the status filter counts what is left.
  const narrowed = useMemo(
    () =>
      invoices.filter(
        (invoice) =>
          matchesSearch(invoice, query) &&
          (owners.length === 0 || owners.includes(invoice.ownerId))
      ),
    [invoices, query, owners]
  )

  const counts = useMemo(() => {
    const next = Object.fromEntries(
      STATUS_FILTERS.map((item) => [item.value, 0])
    ) as Record<StatusFilter, number>
    for (const invoice of narrowed)
      for (const item of STATUS_FILTERS)
        if (matchesStatus(invoice, item.value, steps.get(invoice.id)))
          next[item.value] += 1
    return next
  }, [narrowed, steps])

  // Every row in view, in group order; the page is a slice of it.
  const ordered = useMemo(
    () =>
      orderInvoices(
        narrowed.filter((invoice) =>
          matchesStatus(invoice, status, steps.get(invoice.id))
        ),
        groupBy,
        steps
      ),
    [narrowed, status, groupBy, steps]
  )

  const facts = useMemo<GridFacts>(() => {
    const openByCustomer = new Map<string, number>()
    for (const invoice of invoices)
      if (isOpen(invoice))
        openByCustomer.set(
          invoice.customerId,
          (openByCustomer.get(invoice.customerId) ?? 0) + 1
        )
    return {
      steps,
      openByCustomer,
      owners: ownerBooksOf(invoices, steps),
      shownOwner: owners.length === 1 ? owners[0] : null,
    }
  }, [invoices, steps, owners])

  const pageCount = Math.max(1, Math.ceil(ordered.length / pagination.pageSize))
  // A move or a narrower filter can strand the page index past the end.
  const safePagination =
    pagination.pageIndex < pageCount
      ? pagination
      : { ...pagination, pageIndex: pageCount - 1 }
  const pageStart = safePagination.pageIndex * safePagination.pageSize
  const rows = useMemo(
    () =>
      buildRows(
        ordered.slice(pageStart, pageStart + safePagination.pageSize),
        ordered,
        groupBy,
        steps
      ),
    [ordered, pageStart, safePagination.pageSize, groupBy, steps]
  )
  const totals = useMemo(() => totalsOf(ordered, steps), [ordered, steps])

  const resetPage = useCallback(
    () =>
      setPagination((current) =>
        current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }
      ),
    []
  )

  const changeStatus = useCallback(
    (next: StatusFilter) => {
      setStatus(next)
      setRowSelection({})
      resetPage()
    },
    [resetPage]
  )

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchQuery(value)
      setRowSelection({})
      resetPage()
    },
    [resetPage]
  )

  const changeGroupBy = useCallback(
    (next: GroupBy) => {
      setGroupBy(next)
      setExpanded(true)
      resetPage()
    },
    [resetPage]
  )

  const changeOwners = useCallback(
    (next: OwnerId[]) => {
      setOwners(next)
      setRowSelection({})
      resetPage()
    },
    [resetPage]
  )

  const clearFilters = useCallback(() => {
    setSearchQuery("")
    setOwners([])
    setStatus("all")
    setRowSelection({})
    resetPage()
  }, [resetPage])

  // ── Table ──

  // The data is already the page; only invoice rows can be picked.
  const table = useTable({
    features: dataGridFeatures,
    autoResetPageIndex: false,
    autoResetExpanded: false,
    autoResetCellSelection: false,
    columns: COLUMNS,
    data: rows,
    getRowId: (row) => row.id,
    getSubRows: (row) => (row.kind === "group" ? row.subRows : undefined),
    getRowCanExpand: (row) => row.original.kind === "group",
    manualPagination: true,
    rowCount: ordered.length,
    enableSorting: false,
    enableRowSelection: (row) => row.original.kind === "invoice",
    state: {
      pagination: safePagination,
      expanded,
      rowSelection,
      columnVisibility,
    },
    onColumnVisibilityChange: setColumnVisibility,
    onPaginationChange: setPagination,
    onExpandedChange: setExpanded,
    onRowSelectionChange: setRowSelection,
  })

  // A new or moved invoice: show a status that holds it, then its page.
  if (revealId) {
    const invoice = store.byId.get(revealId)
    if (invoice && !matchesStatus(invoice, status, steps.get(revealId))) {
      setStatus("all")
    } else {
      const index = ordered.findIndex((item) => item.id === revealId)
      setRevealId(null)
      const pageIndex =
        index >= 0 ? Math.floor(index / pagination.pageSize) : -1
      if (pageIndex >= 0 && pageIndex !== pagination.pageIndex)
        setPagination({ ...pagination, pageIndex })
    }
  }

  return {
    store,
    demo,
    mounted,
    panelRef,
    onFadeScroll,
    retried,
    failed,
    setRetried,
    status,
    setStatus,
    groupBy,
    setGroupBy,
    owners,
    setOwners,
    zoom,
    setZoom,
    searchQuery,
    setSearchQuery,
    pagination,
    setPagination,
    expanded,
    setExpanded,
    rowSelection,
    setRowSelection,
    columnVisibility,
    setColumnVisibility,
    overlays,
    revealId,
    setRevealId,
    searchRef,
    originRef,
    steppingAsideRef,
    reopenSheetRef,
    restoreFocusRef,
    storeRef,
    invoices,
    steps,
    narrowed,
    counts,
    ordered,
    facts,
    pageCount,
    safePagination,
    rows,
    totals,
    resetPage,
    changeStatus,
    handleSearchChange,
    changeGroupBy,
    changeOwners,
    clearFilters,
    table,
  }
}
