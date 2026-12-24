"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"

import {
  qualityFreshnessLabel,
  type QualityBatchRow,
  type QualityPayload,
} from "@/lib/quality-contract"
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
import { useTable, type PaginationState } from "@tanstack/react-table"
import { cn } from "cn"

import { useDebouncedValue } from "@/hooks/use-debounced-value"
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
import { toast } from "sonner"

import { TOAST_SUCCESS_ICON } from "../icons"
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
  buildQualityBook,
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
import {
  FlaskConical,
  SearchIcon,
  XIcon,
  ChevronLeftIcon,
  CalendarIcon,
  ChevronRightIcon,
  RefreshCwIcon,
} from "lucide-react"

function lineMatchesQuery(line: IFinanceLine, query: string) {
  if (!query) return true

  return [line.label, ...(line.searchTerms ?? [])]
    .join(" ")
    .toLowerCase()
    .includes(query)
}

function materialLinesOf(book: LineBook): IFinanceLine[] {
  return [...book.income, ...book.expenses, ...book.funding]
}

function getVisibleRangeLabel(monthKeys: string[]) {
  const months = FINANCE_MONTHS.filter((month) => monthKeys.includes(month.key))
  if (months.length === 0) return ""
  if (months.length === 1) return months[0].label
  return `${months[0].label} - ${months[months.length - 1].label}`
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

// The range buttons sit at the toolbar's right edge, placed by their own
// width, and stepped left 28px as Next Range landed (20x CPU at 1920px,
// 2026-11-17). They show once their marker is in the document, as the pager
// does.
const RANGE_AWAIT_WHOLE = "[&:not(:has(>[data-range-end]))]:invisible"

export function TreasuryGridView({ data }: { data?: QualityPayload } = {}) {
  const router = useRouter()
  const [syncing, setSyncing] = useState(false)
  const real = Boolean(data)
  // The lines a person adds and edits; Cash and Operating Flow follow them.
  // 真实模式：首屏行来自 SSR，翻页/筛选走 /api/quality-rows。
  const [book, setBook] = useState<LineBook>(() =>
    data ? buildQualityBook(data.batches) : SEED_BOOK
  )
  const [remote, setRemote] = useState<{
    rows: QualityBatchRow[]
    total: number
  }>({ rows: data?.batches ?? [], total: data?.batchTotal ?? 0 })
  const realBook = real ? book : null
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
  // 首页「本月亮点 → 查看不合格」带 ?view=variance 跳来，直接落到不合格 tab。
  // 真实模式首屏取的是「已判定」批次，默认落同一档，避免闪一下演示状态。
  const [view, setView] = useState<FinanceView>(() => {
    if (real) return "plan"
    if (typeof window === "undefined") return "actuals"
    const fromUrl = new URLSearchParams(window.location.search).get("view")
    return fromUrl === "plan" || fromUrl === "variance" ? fromUrl : "actuals"
  })
  const [section, setSection] = useState<FinanceSection>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() =>
    getDefaultFinanceRange()
  )
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 8,
  })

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

  // 搜索防抖 250ms：输入停下才发请求，避免每敲一键一次全量查询（性能审计 P1-2）。
  const debouncedQuery = useDebouncedValue(searchQuery, 250)
  const search = debouncedQuery.trim().toLowerCase()

  const filteredLines = useMemo(() => {
    if (realBook) return materialLinesOf(realBook)
    return materialLinesOf(book)
      .filter((line) => (section === "all" ? true : line.section === section))
      .filter((line) => lineMatchesQuery(line, search))
  }, [realBook, book, search, section])

  const paginatedLines = useMemo(() => {
    if (realBook) return filteredLines.slice(0, pagination.pageSize)
    const start = pagination.pageIndex * pagination.pageSize
    return filteredLines.slice(start, start + pagination.pageSize)
  }, [realBook, filteredLines, pagination.pageIndex, pagination.pageSize])

  const rowCount = realBook ? remote.total : filteredLines.length

  // 真实行的翻页/搜索/视图切换走 API：老接口服务端分页，本地切片只剩当前页。
  useEffect(() => {
    if (!real || !data?.available) return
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
    fetch(`/api/quality-rows?${params}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (!payload || controller.signal.aborted) return
        const rows = Array.isArray(payload.rows) ? payload.rows : []
        setBook(buildQualityBook(rows))
        setRemote({ rows, total: Number(payload.total) || 0 })
      })
      .catch(() => {
        // 取数失败时保留上一页真实数据，不回落演示数据。
      })
    return () => controller.abort()
  }, [real, data, view, search, pagination.pageIndex, pagination.pageSize])

  const tableRows = useMemo<FinanceTableRow[]>(
    () =>
      paginatedLines.map((line) => ({
        kind: "line" as const,
        id: line.id,
        line,
      })),
    [paginatedLines]
  )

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

  // 同步水位来自后端快照，和「上传同步」放在一起读最清楚。
  const freshness = qualityFreshnessLabel(data?.lastImported)

  const saveLine = useCallback(
    (draft: LineDraft, id: string | null) => {
      if (id && isDerivedId(id)) {
        const before = snapshotOf(book, id)
        setBook((current) =>
          updateDerived(current, buildTreasuryLines(current), id, draft)
        )
        sheet.set({ state: { mode: "view", id } })
        toast.success("批次已保存", {
          icon: TOAST_SUCCESS_ICON,
          description: DERIVED[id].sources
            ? `${draft.label.trim()}：目标已在来源批次线间共享。`
            : `${draft.label.trim()}：已重命名。`,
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
        toast.success("批次已保存", {
          icon: TOAST_SUCCESS_ICON,
          description: `${draft.label.trim()}：目标已计入所有合计。`,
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
      // Show the line where it landed: no search or filter hiding it,
      // on the first page.
      setSearchQuery("")
      setSection("all")
      resetPagination()
      focusTrail.set({ added: added.id })
      sheet.set({ open: false })
      toast.success("批次已添加", {
        icon: TOAST_SUCCESS_ICON,
        description: `${draft.label.trim()}，归类于 ${parent.label}。`,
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
        onViewLine: viewLine,
        editLineOf,
      }),
    [editLineOf, view, visibleMonthKeys, viewLine]
  )

  const table = useTable({
    features: dataGridFeatures,
    data: tableRows,
    columns,
    getRowId: (row) => row.id,
    manualPagination: true,
    pageCount: Math.ceil(rowCount / pagination.pageSize),
    state: {
      pagination,
    },
    onPaginationChange: setPagination,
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

  const emptyMessage =
    "没有符合当前视图的批次线。请清除筛选或换一个关键词。"

  // 取数失败不回落演示行；版式与成功时同款。
  if (data && !data.available) {
    return (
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
              <FrameTitle className="text-balance">检测数据</FrameTitle>
              <FrameDescription className="text-xs text-pretty">—</FrameDescription>
            </div>
          </div>
        </FrameHeader>
        <FramePanel className="bg-card p-0! shadow-none!">
          <div className="flex min-h-40 items-center justify-center text-sm text-muted-foreground">
            数据加载失败
          </div>
        </FramePanel>
      </Frame>
    )
  }

  return (
    <TooltipProvider delay={200}>
      {/* Table */}
      <DataGrid
        table={table}
        recordCount={rowCount}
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
                  检测数据
                </FrameTitle>
                <FrameDescription className="text-xs text-pretty">
                  <span className="inline-flex items-center gap-1.5">
                    <span>{rowCount} 条批次线</span>
                    <span
                      className="size-1 shrink-0 rounded-full bg-gray-500"
                      aria-hidden="true"
                    />
                    <span>检测合计</span>
                  </span>
                </FrameDescription>
              </div>
            </div>

            <div className="flex min-w-0 items-center gap-3">
              {freshness ? (
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  同步于 {freshness}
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

          <FramePanel className="bg-card p-0! shadow-none!">
            <div className="flex flex-wrap items-center justify-between gap-2 px-(--frame-panel-header-px)">
              <Tabs
                value={view}
                onValueChange={(value) => setView(value as FinanceView)}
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
                    placeholder="搜索批次"
                    aria-label="搜索批次"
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
              </div>

              <div
                className={cn(
                  "flex flex-wrap items-center gap-2",
                  RANGE_AWAIT_WHOLE
                )}
              >
                <ButtonGroup>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="上一段"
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
                    aria-label="下一段"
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
                    清除筛选
                  </Button>
                ) : null}
                <span data-range-end hidden />
              </div>
            </div>

            <Separator />

            <DataGridScrollArea>
              <DataGridTable />
            </DataGridScrollArea>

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
