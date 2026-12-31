"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  DataGrid,
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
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
import { IconTile } from "@/components/reui/icon-tile"
import { useTable, type PaginationState, type SortingState } from "@tanstack/react-table"
import { cn } from "cn"

import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useIsMobile } from "@/hooks/use-mobile"
import { endOfMonth, format, parseISO } from "date-fns"
import { type DateRange } from "react-day-picker"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { ButtonGroup } from "@/components/ui/button-group"
import { Calendar } from "@/components/ui/calendar"
import { Card, CardContent } from "@/components/ui/card"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Detached, useDetachedState } from "@/hooks/use-detached-state"
import { useMounted } from "@/hooks/use-mounted"
import { toast } from "sonner"

import { TOAST_SUCCESS_ICON } from "../icons"
import type { QualityBatchRow, QualityPayload } from "@/lib/quality-contract"
import { qualityFreshnessLabel } from "@/lib/quality-contract"
import { buildQualityBook as buildQualityBookReal } from "../lines/data"
import {
  addLine,
  DERIVED,
  draftOf,
  isDerivedId,
  parentMeta,
  parentOf,
  removeLine,
  restoreSnapshot,
  snapshotOf,
  updateDerived,
  updateLine,
  type LineDraft,
} from "./book"
import { createTreasuryColumns } from "./columns"
import {
  DEFAULT_RANGE_START,
  FINANCE_MONTHS,
  FINANCE_VIEW_TABS,
  buildTreasuryLines,
  SECTION_OPTIONS,
  SEED_BOOK,
  type FinanceSection,
  type FinanceTableRow,
  type FinanceView,
  type IFinanceLine,
  type LineBook,
} from "./data"
import { LineSheet, type LineSheetState } from "./line-sheet"
import { MobileQualityBatchCards } from "./mobile-quality-batch-cards"
import {
  FlaskConical,
  RefreshCwIcon,
  SearchIcon,
  XIcon,
  ChevronLeftIcon,
  CalendarIcon,
  ChevronRightIcon,
} from "lucide-react"

/** 列头 id → 服务端排序字段（与 lib/quality/snapshot.ts 白名单一致）。 */
const SORT_FIELD_MAP: Record<string, string> = {
  line: "entrust_no",
  material: "material",
  origin: "origin",
  spec: "spec",
  date: "test_date",
  status: "status",
}

function lineMatchesQuery(line: IFinanceLine, query: string) {
  if (!query) return true

  return [line.label, ...(line.searchTerms ?? [])]
    .join(" ")
    .toLowerCase()
    .includes(query)
}

function zhMonthLabel(key: string) {
  const d = parseISO(`${key}-01`)
  return `${format(d, "yyyy年M月")}`
}

function getVisibleRangeLabel(monthKeys: string[]) {
  const months = FINANCE_MONTHS.filter((month) => monthKeys.includes(month.key))
  if (months.length === 0) return ""
  if (months.length === 1) return zhMonthLabel(months[0].key)
  return `${zhMonthLabel(months[0].key)} - ${zhMonthLabel(months[months.length - 1].key)}`
}

function getFinanceMonthDate(monthKey: string) {
  return parseISO(`${monthKey}-01`)
}

function getFinanceMonthEndDate(monthKey: string) {
  return endOfMonth(getFinanceMonthDate(monthKey))
}

function getDefaultFinanceRange(): DateRange {
  const startIndex = Math.min(DEFAULT_RANGE_START, FINANCE_MONTHS.length - 1)
  const endIndex = FINANCE_MONTHS.length - 1

  return {
    from: getFinanceMonthDate(FINANCE_MONTHS[startIndex].key),
    to: getFinanceMonthEndDate(FINANCE_MONTHS[endIndex].key),
  }
}

function getFinanceRangeIndices(range: DateRange | undefined) {
  const fallbackStart = Math.min(DEFAULT_RANGE_START, FINANCE_MONTHS.length - 1)
  const fallbackEnd = FINANCE_MONTHS.length - 1

  if (!range?.from) {
    return {
      startIndex: fallbackStart,
      endIndex: fallbackEnd,
    }
  }

  const fromKey = format(range.from, "yyyy-MM")
  const toKey = format(range.to ?? range.from, "yyyy-MM")
  const fromIndex = FINANCE_MONTHS.findIndex((month) => month.key === fromKey)
  const toIndex = FINANCE_MONTHS.findIndex((month) => month.key === toKey)

  if (fromIndex === -1 || toIndex === -1) {
    return {
      startIndex: fallbackStart,
      endIndex: fallbackEnd,
    }
  }

  return {
    startIndex: Math.min(fromIndex, toIndex),
    endIndex: Math.max(fromIndex, toIndex),
  }
}

/**
 * 「物料名称」列（id=material）是唯一的 meta.autoSize 吸收列。照库存页
 * （project-budget-constants.ts 的 PREFILL）：SSR 帧就把余量灌给它，
 * hydrate 后 autoSize commit 的布局与首帧一致，刷新不跳。
 * ⛔ 选择器必须指向真正的 autoSize 列；之前写 line（委托编号）导致
 *    首帧把余量错灌给委托编号列，右侧各列左右跳。
 */
const PREFILL = cn(
  "[&_[data-slot=data-grid-table]]:min-w-full!",
  "data-prefill:[&_col[style*='--col-material-size']]:w-auto!",
  "data-prefill:[&_thead_th[data-col-id=material]]:w-auto!"
)

/** How long a toast with Undo stays, as the plan pages' do. */
const UNDO_TOAST_MS = 6000

// The pager's page buttons sit at the footer's right edge, placed by their
// own width. A slow device paints before the last of them has arrived, and
// the first then stepped left as the rest landed (200px at 20x CPU, on
// Transactions). The footer shows once its last node, the marker that ends
// it, is in the document, as the app header's actions do.
const PAGER_AWAIT_WHOLE = "[&:not(:has(>[data-pager-end]))]:invisible"
/** The marker PAGER_AWAIT_WHOLE waits for. Not rendered, so it takes no gap. */
const PAGER_END = <span data-pager-end hidden />

export function TreasuryGridView({ data }: { data?: QualityPayload } = {}) {
  const mounted = useMounted()
  const isMobile = useIsMobile(640)
  const router = useRouter()
  const [syncing, setSyncing] = useState(false)
  // 同步水位来自后端快照，和「上传同步」放在一起读最清楚。
  const freshness = qualityFreshnessLabel(data?.lastImported)
  // The lines a person adds and edits; Cash and Operating Flow follow them.
  const [book, setBook] = useState<LineBook>(() => data ? buildQualityBookReal(data.batches) : SEED_BOOK)
  // 真实总数来自 /api/quality-rows（SSR 首屏只有 20 行，不能当总数）。
  const [remote, setRemote] = useState<{ rows: QualityBatchRow[]; total: number }>({
    rows: data?.batches ?? [],
    total: data?.batchTotal ?? 0,
  })
  const treasuryLines = useMemo(() => buildTreasuryLines(book), [book])
  // The sheet's state is detached: opening or closing it renders the sheet,
  // not the grid (hooks/use-detached-state.ts).
  const sheet = useDetachedState<{
    state: LineSheetState | null
    open: boolean
  }>({ state: null, open: false })
  // Where focus goes back to when the sheet closes, and a line just added,
  // which takes the focus instead. Detached too: nothing renders from it.
  // The opener is kept by its data-focus-key: a save rebuilds the grid's
  // rows, so the element it was may be gone by the time the sheet closes.
  const focusTrail = useDetachedState<{
    opener: string | null
    added: string | null
  }>({ opener: null, added: null })
  const [view, setView] = useState<FinanceView>("actuals")
  const [section, setSection] = useState<FinanceSection>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() =>
    getDefaultFinanceRange()
  )
  // 对照实验：默认全部展开，所有明细行平铺显示（不再折叠子行）。
  const [expandedLineIds, setExpandedLineIds] = useState<
    Record<string, boolean>
  >({
    cash: true,
    burn: true,
    income: true,
    expenses: true,
    funding: true,
  })
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 5,
  })

  const [sorting, setSorting] = useState<SortingState>([])

  const resetPagination = useCallback(() => {
    setPagination((current) =>
      current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }
    )
  }, [])

  const visibleRange = useMemo(
    () => getFinanceRangeIndices(dateRange),
    [dateRange]
  )

  const visibleMonthKeys = useMemo(
    () =>
      FINANCE_MONTHS.slice(
        visibleRange.startIndex,
        visibleRange.endIndex + 1
      ).map((month) => month.key),
    [visibleRange.endIndex, visibleRange.startIndex]
  )

  // 搜索防抖 250ms：输入停下才发 /api/quality-rows，避免每敲一键一次全量查询（性能审计 P1-2）。
  const debouncedQuery = useDebouncedValue(searchQuery, 250)
  const search = debouncedQuery.trim().toLowerCase()

  // 真实模式：翻页/tab/搜索走 /api/quality-rows 服务端分页。
  // SSR 首屏只给了 20 行，不能当全量；book 与分页总数都改成 API 的当前页。
  useEffect(() => {
    if (!data?.available) return
    const controller = new AbortController()
    const params = new URLSearchParams({
      page: String(pagination.pageIndex + 1),
      pageSize: String(pagination.pageSize),
      year: data.year,
    })
    if (view === "actuals") params.set("status", "testing")
    else if (view === "plan") params.set("status", "judged")
    else params.set("verdict", "不合格")
    if (search) params.set("search", search)
    const sort = sorting[0]
    const sortField = sort ? SORT_FIELD_MAP[sort.id] : undefined
    if (sortField) {
      params.set("sortBy", sortField)
      params.set("sortDir", sort.desc ? "desc" : "asc")
    }
    fetch(`/api/quality-rows?${params}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (!payload || controller.signal.aborted) return
        const rows = Array.isArray(payload.rows) ? payload.rows : []
        setBook(buildQualityBookReal(rows))
        setRemote({ rows, total: Number(payload.total) || 0 })
      })
      .catch(() => {
        // 取数失败保留上一页真实数据，不回落演示。
      })
    return () => controller.abort()
  }, [data, view, search, pagination.pageIndex, pagination.pageSize, sorting])

  const filteredRootLines = useMemo(() => {
    const rootMatches = new Map<string, boolean>()
    const childMatchesByParent = new Map<string, IFinanceLine[]>()

    const lines = treasuryLines
      .filter((line) => (section === "all" ? true : line.section === section))
      .filter((line) => {
        if (!search) return true

        const rootMatchesQuery = lineMatchesQuery(line, search)
        const childMatches = (line.children ?? []).filter((child) =>
          lineMatchesQuery(child, search)
        )

        if (rootMatchesQuery) {
          rootMatches.set(line.id, true)
        }

        if (childMatches.length > 0) {
          childMatchesByParent.set(line.id, childMatches)
        }

        return rootMatchesQuery || childMatches.length > 0
      })

    return {
      lines,
      rootMatches,
      childMatchesByParent,
    }
  }, [search, section, treasuryLines])

  // API 已按 tab 过滤好（status/verdict），直接平铺当前页，不再按 view 二次分组
  // —— 否则「已判定」会把 API 返回的不合格行错误地分流到别的 tab。
  const tableRows = useMemo<FinanceTableRow[]>(() => {
    if (!data) return []
    // API 已按 tab 过滤：三组合并就是当前页全部行，顺序与 buildQualityBook 一致。
    const book = buildQualityBookReal(remote.rows)
    return [...book.income, ...book.expenses, ...book.funding].map((line) => ({
      kind: "line" as const,
      id: line.id,
      line,
    }))
  }, [data, remote.rows])

  const rememberOpener = useCallback(
    () =>
      focusTrail.set({
        opener:
          document.activeElement instanceof HTMLElement
            ? (document.activeElement.dataset.focusKey ?? null)
            : null,
      }),
    [focusTrail]
  )

  const viewLine = useCallback(
    (lineId: string) => {
      rememberOpener()
      sheet.set({ state: { mode: "view", id: lineId }, open: true })
    },
    [rememberOpener, sheet]
  )

  // Every line item opens straight in the form from its row's Edit, the
  // worked-out ones under Cash and Operating Flow too; Cancel there closes,
  // where an edit begun in the read goes back to it.
  const editLineOf = useCallback(
    (lineId: string) =>
      parentOf(book, lineId) || isDerivedId(lineId)
        ? () => {
            rememberOpener()
            sheet.set({
              state: { mode: "edit", id: lineId, fromView: false },
              open: true,
            })
          }
        : null,
    [book, rememberOpener, sheet]
  )

  /** 手动同步：走 LIMS 桥增量入库，成功后刷新 SSR 快照。 */
  const syncNow = useCallback(async () => {
    if (syncing) return
    setSyncing(true)
    try {
      const res = await fetch("/api/quality-sync", { method: "POST" })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        message?: string
      }
      if (!res.ok || json.error || json.ok === false) {
        throw new Error(json.error ?? json.message ?? `HTTP ${res.status}`)
      }
      toast.success("检测数据已同步", {
        description: json.message ?? "已拉取桥上的最新检测数据并入库。",
      })
      router.refresh()
    } catch (error) {
      toast.error("同步失败", {
        description: error instanceof Error ? error.message : "请稍后重试。",
      })
    } finally {
      setSyncing(false)
    }
  }, [router, syncing])

  const saveLine = useCallback(
    (draft: LineDraft, id: string | null) => {
      if (id && isDerivedId(id)) {
        const before = snapshotOf(book, id)
        setBook((current) =>
          updateDerived(current, buildTreasuryLines(current), id, draft)
        )
        sheet.set({ state: { mode: "view", id } })
        toast.success("明细已保存", {
          icon: TOAST_SUCCESS_ICON,
          description: DERIVED[id].sources
            ? `${draft.label.trim()}：关联批次的同名项已同步更新`
            : `${draft.label.trim()}：已重命名`,
          duration: UNDO_TOAST_MS,
          action: {
            label: "撤销",
            onClick: () =>
              setBook((current) => restoreSnapshot(current, before)),
          },
        })
        return
      }

      if (id) {
        const before = draftOf(book, id)
        setBook((current) => updateLine(current, id, draft))
        sheet.set({ state: { mode: "view", id } })
        toast.success("明细已保存", {
          icon: TOAST_SUCCESS_ICON,
          description: `${draft.label.trim()}：检测明细已更新`,
          duration: UNDO_TOAST_MS,
          action: before
            ? {
                label: "撤销",
                onClick: () =>
                  setBook((current) => updateLine(current, id, before)),
              }
            : undefined,
        })
        return
      }

      const added = addLine(book, draft)
      const parent = parentMeta(draft.parent)
      setBook(added.book)
      // Show the line where it landed: no search or filter hiding it, its
      // parent open, the first page.
      setSearchQuery("")
      setSection("all")
      setExpandedLineIds((current) => ({ ...current, [draft.parent]: true }))
      resetPagination()
      focusTrail.set({ added: added.id })
      sheet.set({ open: false })
      toast.success("明细已添加", {
        icon: TOAST_SUCCESS_ICON,
        description: `${draft.label.trim()}：已添加到「${parent.label}」`,
        duration: UNDO_TOAST_MS,
        action: {
          label: "撤销",
          onClick: () => setBook((current) => removeLine(current, added.id)),
        },
      })
    },
    [book, focusTrail, resetPagination, sheet]
  )

  // A line just added scrolls into view once the grid has drawn its row; the
  // sheet hands it the focus as it closes (sheetFinalFocus).
  useEffect(() => {
    const id = focusTrail.get().added
    if (!id) return
    document
      .querySelector<HTMLElement>(`[data-line-id="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ block: "nearest" })
  }, [book, focusTrail])

  const sheetFinalFocus = useCallback(() => {
    const { added, opener } = focusTrail.get()
    if (added) {
      focusTrail.set({ added: null })
      return (
        document.querySelector<HTMLElement>(
          `[data-line-id="${CSS.escape(added)}"]`
        ) ?? true
      )
    }
    return opener
      ? (document.querySelector<HTMLElement>(
          `[data-focus-key="${CSS.escape(opener)}"]`
        ) ?? true)
      : true
  }, [focusTrail])

  const columns = useMemo(
    () =>
      createTreasuryColumns({
        view,
        visibleMonthKeys,
        isExpanded: (lineId) => Boolean(expandedLineIds[lineId]),
        onToggleExpanded: (lineId) => {
          setExpandedLineIds((current) => ({
            ...current,
            [lineId]: !current[lineId],
          }))
        },
        onViewLine: viewLine,
        editLineOf,
      }),
    [editLineOf, expandedLineIds, view, visibleMonthKeys, viewLine]
  )

  const table = useTable({
    features: dataGridFeatures,
    data: tableRows,
    columns,
    getRowId: (row) => row.id,
    manualPagination: true,
    manualSorting: true,
    pageCount: Math.ceil((data ? remote.total : filteredRootLines.lines.length) / pagination.pageSize),
    state: {
      pagination,
      sorting,
    },
    onPaginationChange: setPagination,
    onSortingChange: (updater) => {
      setSorting(updater)
      resetPagination()
    },
  })

  const visibleMonthCount = visibleRange.endIndex - visibleRange.startIndex + 1
  const canShiftBack = visibleRange.startIndex > 0
  const canShiftForward = visibleRange.endIndex < FINANCE_MONTHS.length - 1

  const shiftVisibleRange = useCallback(
    (delta: number) => {
      setDateRange((current) => {
        const currentRange = getFinanceRangeIndices(current)
        const maxStart = Math.max(0, FINANCE_MONTHS.length - visibleMonthCount)
        const nextStart = Math.max(
          0,
          Math.min(maxStart, currentRange.startIndex + delta)
        )
        const nextEnd = Math.min(
          FINANCE_MONTHS.length - 1,
          nextStart + visibleMonthCount - 1
        )

        return {
          from: getFinanceMonthDate(FINANCE_MONTHS[nextStart].key),
          to: getFinanceMonthEndDate(FINANCE_MONTHS[nextEnd].key),
        }
      })
      resetPagination()
    },
    [resetPagination, visibleMonthCount]
  )

  const handleRangePick = useCallback(
    (nextRange: DateRange | undefined) => {
      if (!nextRange?.from) {
        setDateRange(getDefaultFinanceRange())
        resetPagination()
        return
      }

      const fromKey = format(nextRange.from, "yyyy-MM")
      const toKey = format(nextRange.to ?? nextRange.from, "yyyy-MM")
      const orderedKeys = [fromKey, toKey].sort()

      setDateRange({
        from: getFinanceMonthDate(orderedKeys[0]),
        to: getFinanceMonthEndDate(orderedKeys[1]),
      })
      resetPagination()
    },
    [resetPagination]
  )

  const emptyMessage = "暂无数据"

  return (
    <TooltipProvider delay={200}>
      {/* Table */}
      <DataGrid
        table={table}
        recordCount={data ? remote.total : filteredRootLines.lines.length}
        emptyMessage={emptyMessage}
        i18n={{
          labels: {
            rowsPerPage: "每页行数",
            paginationInfo: ({ from, to, count }) =>
              `${from} - ${to} / 共 ${count}`,
            previousPage: "上一页",
            nextPage: "下一页",
            goToPage: (page) => `第 ${page} 页`,
            paginationEllipsis: "…",
          },
        }}
        tableLayout={{
          dense: true,
          footerBackground: true,
          columnsResizable: true,
        }}
      >
        {/* The block's sm spacing, but a 16px inset left and right, as the chart
            above and every other frame on Margin's pages: the header, the
            toolbar rows, the first and last columns and the footer line up
            with them (the developer's request, 2026-11-13). */}
        <Frame
          dense
          variant="default"
          spacing="sm"
          className="w-full [--frame-panel-footer-px-base:--spacing(4)] [--frame-panel-header-px-base:--spacing(4)] [--frame-panel-px-base:--spacing(4)]"
        >
          <FrameHeader className="flex-row items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <IconTile size="sm" aria-hidden="true">
                <FlaskConical />
              </IconTile>
              <div className="flex flex-col gap-px">
                <FrameTitle className="text-balance">
                  检测系统
                </FrameTitle>
                <FrameDescription className="text-xs text-pretty">
                  <span className="inline-flex items-center gap-1.5">
                    <span>{data ? remote.total : filteredRootLines.lines.length} 条可见行</span>
                    <span
                      className="size-1 shrink-0 rounded-full bg-gray-500"
                      aria-hidden="true"
                    />
                    <span>检测记录</span>
                  </span>
                </FrameDescription>
              </div>
            </div>

            <div className="flex min-w-0 items-center gap-3">
              {freshness ? (
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  更新于 {freshness}
                </span>
              ) : null}
              <Button
                type="button"
                data-focus-key="upload-sync"
                className="min-w-[92px]"
                onClick={() => void syncNow()}
                disabled={syncing}
              >
                {syncing ? (
                  <Spinner aria-hidden="true" className="size-4" />
                ) : (
                  <RefreshCwIcon className="size-4" aria-hidden="true" />
                )}
                {syncing ? "同步中…" : "上传同步"}
              </Button>
            </div>
          </FrameHeader>

          <FramePanel
            data-prefill={mounted ? undefined : ""}
            className={cn("bg-card p-0! shadow-none!", PREFILL)}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-(--frame-panel-header-px)">
              <Tabs
                value={view}
                onValueChange={(value) => {
                  setView(value as FinanceView)
                  resetPagination()
                }}
              >
                <TabsList
                  variant="line"
                  className="mt-(--frame-panel-header-py) gap-5"
                >
                  {FINANCE_VIEW_TABS.map((tab) => (
                    <TabsTrigger
                      key={tab.value}
                      value={tab.value}
                      className="px-0 pt-0 pb-(--frame-panel-header-py)"
                    >
                      {tab.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>

            <Separator />

            <div className="flex flex-wrap items-center justify-between gap-2 px-(--frame-panel-header-px) py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <InputGroup className="w-full min-w-52 sm:w-[260px]">
                  <InputGroupAddon align="inline-start">
                    <SearchIcon
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </InputGroupAddon>
                  <InputGroupInput
                    value={searchQuery}
                    onChange={(event) => {
                      setSearchQuery(event.target.value)
                      resetPagination()
                    }}
                    placeholder="搜索行项目"
                    aria-label="搜索行项目"
                  />
                  {searchQuery.length > 0 ? (
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        size="icon-xs"
                        aria-label="清除搜索"
                        onClick={() => {
                          setSearchQuery("")
                          resetPagination()
                        }}
                      >
                        <XIcon className="size-4" aria-hidden="true" />
                      </InputGroupButton>
                    </InputGroupAddon>
                  ) : null}
                </InputGroup>

                {/* 财务分类下拉是演示块遗留，真实检测数据模式下不显示。 */}
                {!data?.available ? (
                  <Select
                    value={section}
                    onValueChange={(value) => {
                      setSection(value as FinanceSection)
                      resetPagination()
                    }}
                    items={SECTION_OPTIONS}
                  >
                    <SelectTrigger className="w-[168px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {SECTION_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                ) : null}
              </div>

              {/* 财务月份窗口写死在 2026-06~10，与真实检测日期无关，真实模式下不显示。 */}
              {!data?.available ? (
                <div className="flex flex-wrap items-center gap-2">
                <ButtonGroup>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="上一段时间"
                    disabled={!canShiftBack}
                    onClick={() => shiftVisibleRange(-visibleMonthCount)}
                  >
                    <ChevronLeftIcon aria-hidden="true" />
                  </Button>

                  <Popover>
                    <PopoverTrigger
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          className="group/pick-date w-[236px] justify-between font-normal tabular-nums"
                        >
                          <span className="truncate">
                            {getVisibleRangeLabel(visibleMonthKeys)}
                          </span>
                          <CalendarIcon
                            className="shrink-0 text-muted-foreground/80 transition-colors group-hover/pick-date:text-foreground"
                            aria-hidden="true"
                          />
                        </Button>
                      }
                    />
                    <PopoverContent align="end" className="w-auto p-0">
                      <Card className="p-0">
                        <CardContent className="p-0">
                          <Calendar
                            mode="range"
                            selected={dateRange}
                            onSelect={handleRangePick}
                            numberOfMonths={2}
                            disabled={{
                              before: getFinanceMonthDate(
                                FINANCE_MONTHS[0].key
                              ),
                              after: getFinanceMonthEndDate(
                                FINANCE_MONTHS[FINANCE_MONTHS.length - 1].key
                              ),
                            }}
                            className="rounded-lg"
                          />
                        </CardContent>
                      </Card>
                    </PopoverContent>
                  </Popover>

                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="下一段时间"
                    disabled={!canShiftForward}
                    onClick={() => shiftVisibleRange(visibleMonthCount)}
                  >
                    <ChevronRightIcon aria-hidden="true" />
                  </Button>
                </ButtonGroup>

                {searchQuery.trim().length > 0 || section !== "all" ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setSearchQuery("")
                      setSection("all")
                      resetPagination()
                    }}
                  >
                    Clear
                  </Button>
                ) : null}
                </div>
              ) : null}
            </div>

            <Separator />

            {isMobile ? (
              <MobileQualityBatchCards rows={tableRows} emptyMessage={emptyMessage} />
            ) : (
              <>
                <p className="text-muted-foreground px-(--frame-panel-header-px) pt-2 text-xs md:hidden">
                  左右滑动查看全部列
                </p>
                <DataGridScrollArea>
                  <DataGridTable />
                </DataGridScrollArea>
              </>
            )}

            <Separator />

            <FrameFooter className={PAGER_AWAIT_WHOLE}>
              <DataGridPagination />
              {PAGER_END}
            </FrameFooter>
          </FramePanel>
        </Frame>
      </DataGrid>
      <Detached state={sheet}>
        {({ state, open }) => (
          <LineSheet
            state={state}
            open={open}
            book={book}
            lines={treasuryLines}
            onOpenChange={(next) => sheet.set({ open: next })}
            onEdit={(id) =>
              sheet.set({ state: { mode: "edit", id, fromView: true } })
            }
            onCancelEdit={(id) => sheet.set({ state: { mode: "view", id } })}
            onOpenLine={(id) => sheet.set({ state: { mode: "view", id } })}
            onSave={saveLine}
            finalFocus={sheetFinalFocus}
          />
        )}
      </Detached>
    </TooltipProvider>
  )
}
