"use client"

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react"
import { dataGridFeatures } from "@/components/reui/data-grid/data-grid"
import {
  useTable,
  type ExpandedState,
  type OnChangeFn,
  type PaginationState,
} from "@tanstack/react-table"

import { useMounted } from "@/hooks/use-mounted"

import { figuresOf, lineMatches, overUnderOf } from "./budget-math"
import { buildRows } from "./budget-rows"
import { forecastEndOf, windowOf } from "./burn-math"
import { COLUMN_SIZES, COLUMNS } from "./columns"
import type { Line } from "./data"
import { inventoryColumns } from "./inventory-columns"
import {
  ALL_GROUPS_OPEN,
  COLUMN_PINNING,
  PHONE_LINE_SIZE,
  PHONE_PINNING,
  useWide,
} from "./project-budget-constants"
import type { ProjectBudgetState } from "./project-budget-state"

export type ProjectBudgetTableInput = {
  state: ProjectBudgetState
  inventory: boolean
  material: boolean
}

// 库存模式：搜索覆盖名称/编码/规格/分类。
// 财务 demo 保持原来的预算口径，一行不动。
function invMatch(line: Line, query: string) {
  if (!query) return true
  const inv =
    "inv" in line
      ? (line as Line & { inv: { code: string; spec: string; category: string } })
          .inv
      : null
  return [
    line.name,
    inv?.code ?? "",
    inv?.spec ?? "",
    inv?.category ?? "",
  ].some((text) => text.toLowerCase().includes(query))
}

/** Filtering, grouping, the tanstack table and the first-paint sizing. */
export function useProjectBudgetTable({
  state,
  inventory,
  material,
}: ProjectBudgetTableInput) {
  const {
    demo,
    failed,
    searchQuery,
    view,
    groupBy,
    invCategory,
    expanded,
    setExpanded,
    sorting,
    setSorting,
    invPage,
    invPageSize,
    goToPage,
    invData,
    store,
    rowSelection,
    setRowSelection,
    restoreFocusRef,
    searchRef,
  } = state

  // ── Derived budget ──

  // The empty demo starts from no lines; one added there still shows.
  const lines = useMemo(() => {
    if (failed) return []
    if (demo !== "empty") return store.lines
    return store.lines.filter((line) => store.marks[line.id] === "new")
  }, [failed, demo, store.lines, store.marks])

  const query = searchQuery.trim().toLowerCase()
  const narrowed = query !== "" || view !== null

  const shownLines = useMemo(
    () =>
      lines.filter((line) => {
        if (inventory) {
          const inv = "inv" in line ? (line as Line & { inv: { status: string; category: string } }).inv : null
          const status = inv?.status
          if (view === "out" && status !== "out") return false
          if (view === "low" && status !== "low") return false
          if (view === "ok" && !["ok", "warn", "watch"].includes(status ?? ""))
            return false
          if (view === "na" && status !== "na") return false
          if (invCategory && inv?.category !== invCategory) return false
          return invMatch(line, query)
        }
        if (view === "over" && overUnderOf(line) >= 0) return false
        if (view === "under" && overUnderOf(line) <= 0) return false
        if (view === "late" && forecastEndOf(line) <= line.end) return false
        return lineMatches(line, query)
      }),
    [lines, view, query, inventory, invCategory]
  )

  const rows = useMemo(
    () => buildRows(shownLines, groupBy),
    [shownLines, groupBy]
  )
  // The footer and the tiles are the whole project's.
  const totals = useMemo(() => figuresOf(shownLines), [shownLines])
  const schedule = useMemo(() => windowOf(store.lines), [store.lines])

  // A narrowed view opens every group, so no match hides in a folded one,
  // but no line's spend; clearing it brings back the reader's folds.
  const narrowKey = JSON.stringify([query, view])
  const [narrowExpanded, setNarrowExpanded] = useState<{
    key: string
    value: ExpandedState
  }>({ key: narrowKey, value: ALL_GROUPS_OPEN })
  if (narrowed && narrowExpanded.key !== narrowKey) {
    setNarrowExpanded({ key: narrowKey, value: ALL_GROUPS_OPEN })
  }
  const expandedState = narrowed ? narrowExpanded.value : expanded
  const handleExpandedChange = useCallback<OnChangeFn<ExpandedState>>(
    (updater) => {
      if (narrowed) {
        setNarrowExpanded((current) => ({
          key: current.key,
          value:
            typeof updater === "function" ? updater(current.value) : updater,
        }))
      } else setExpanded(updater)
    },
    [narrowed, setExpanded]
  )

  // ── Table ──

  const wide = useWide()
  const columns = useMemo(
    () =>
      inventory
        ? inventoryColumns(
            material ? "经济批量" : "最小生产量",
            // 原材料库存不显示规格；产品库存不显示批号与到货待检。
            material ? ["spec"] : ["lot", "pending"]
          )
        : COLUMNS,
    [inventory, material]
  )
  // 分页状态来自取数 hook；分页器改动直接回写，触发下一页取数。
  const pagination = useMemo<PaginationState>(
    () => ({
      pageIndex: Math.max(0, invPage - 1),
      pageSize: invPageSize,
    }),
    [invPage, invPageSize]
  )
  const handlePaginationChange: OnChangeFn<PaginationState> = useCallback(
    (updater) => {
      const next = typeof updater === "function" ? updater(pagination) : updater
      goToPage(next.pageIndex + 1, next.pageSize)
    },
    [pagination, goToPage]
  )
  const table = useTable({
    features: dataGridFeatures,
    // 库存页 5 列对齐老版：编码 / 名称 / 现存量·安全 / 缺口·批量 / 状态。
    columns: columns,
    data: rows,
    getRowId: (row) => row.id,
    getSubRows: (row) => row.subRows,
    // A group opens into its lines; a line opens in the sheet.
    getRowCanExpand: (row) => row.original.kind === "group",
    // Every line shows; the workstreams are the structure, not pages.
    manualPagination: true,
    // 排序同样交给服务端，在当前页上再排一次没有意义。
    manualSorting: inventory,
    // v9 用 rowCount 算总页数；缺了它 getPageCount() 恒 0，原生分页器不渲染页码。
    rowCount: inventory && invData ? invData.total : shownLines.length,
    paginateExpandedRows: false,
    autoResetExpanded: false,
    state: {
      expanded: expandedState,
      sorting,
      rowSelection,
      pagination,
      columnPinning: inventory ? { start: [], end: [] } : wide ? COLUMN_PINNING : PHONE_PINNING,
    },
    enableRowSelection: true,
    enableSubRowSelection: true,
    onExpandedChange: handleExpandedChange,
    onSortingChange: setSorting,
    onPaginationChange: handlePaginationChange,
    onRowSelectionChange: setRowSelection,
  })

  // Only on crossing the breakpoint, so a width the user dragged stays. Before
  // paint: a phone that opens the page from another one never sees the wide
  // Line first.
  const sizedForRef = useRef<boolean | null>(null)
  useLayoutEffect(() => {
    // 库存页没有 line 列；写一条它的 sizing 只会多触发一次列宽测量。
    if (inventory) return
    if (sizedForRef.current === wide) return
    sizedForRef.current = wide
    table.setColumnSizing((sizing) => ({
      ...sizing,
      line: wide ? COLUMN_SIZES.line : PHONE_LINE_SIZE,
    }))
  }, [inventory, table, wide])

  const selected = shownLines.filter((line) => rowSelection[line.id] === true)
  const hasSelection = selected.length > 0

  useEffect(() => {
    if (hasSelection || !restoreFocusRef.current) return
    restoreFocusRef.current = false
    searchRef.current?.focus()
  }, [hasSelection, restoreFocusRef, searchRef])

  const afterBulk = () => {
    restoreFocusRef.current = true
    setRowSelection({})
  }

  const showOverview = lines.length > 0 && demo !== "loading"

  // What PREFILL draws on a phone until the grid has measured: read while the
  // table still holds the widths the server drew.
  const mounted = useMounted()
  // 财务 demo 首屏要把宽 line 列换成手机窄列，所以预填宽度按差值算；
  // 库存表没有 line 列，沿用那个公式会让预填视口比挂载后窄一截，
  // 刷新时可见列会左右跳——库存直接用列宽合计。
  const prefillStyle = (inventory
    ? {
        "--budget-phone-width": `${table.getTotalSize()}px`,
      }
    : {
        "--budget-phone-line": PHONE_LINE_SIZE,
        "--budget-phone-width": `${table.getTotalSize() - COLUMN_SIZES.line + PHONE_LINE_SIZE}px`,
      }) as unknown as CSSProperties

  return {
    lines,
    narrowed,
    shownLines,
    rows,
    totals,
    schedule,
    expandedState,
    handleExpandedChange,
    table,
    selected,
    hasSelection,
    afterBulk,
    showOverview,
    mounted,
    prefillStyle,
  }
}

export type ProjectBudgetTable = ReturnType<typeof useProjectBudgetTable>
