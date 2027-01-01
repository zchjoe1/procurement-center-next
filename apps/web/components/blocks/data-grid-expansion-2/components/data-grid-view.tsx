"use client"

import { useCallback, useMemo, useState } from "react"
import {
  DataGrid,
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import {
  DataGridTable,
  DataGridTableFootRow,
  DataGridTableFootRowCell,
} from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { useTable, type PaginationState } from "@tanstack/react-table"

import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "cn"
import { endOfMonth, format, parseISO } from "date-fns"
import { type DateRange } from "react-day-picker"

import { Button } from "@/components/ui/button"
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
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, ClipboardList, PlusIcon, SearchIcon, XIcon } from "lucide-react"

import { createPlanColumns, createSummaryColumns, createTreasuryColumns } from "./columns"
import { MobileMethodCards } from "./mobile-method-cards"
import { MobilePlanCards } from "./mobile-plan-cards"
import {
  DEFAULT_RANGE_START,
  FINANCE_MONTHS,
  FINANCE_VIEW_TABS,
  monthsFromLines,
  formatFinanceCurrency,
  getFinanceDisplayValue,
  SECTION_OPTIONS,
  TREASURY_LINES,
  type FinanceSection,
  type FinanceTableRow,
  type FinanceView,
  type IFinanceLine,
  type IFinanceMonth,
} from "./data"

function lineMatchesQuery(line: IFinanceLine, query: string) {
  if (!query) return true

  return [line.label, ...(line.searchTerms ?? [])]
    .join(" ")
    .toLowerCase()
    .includes(query)
}

function buildFinanceRows({
  lines,
  query,
  expandedLineIds,
  rootMatches,
  childMatchesByParent,
}: {
  lines: IFinanceLine[]
  query: string
  expandedLineIds: Record<string, boolean>
  rootMatches: Map<string, boolean>
  childMatchesByParent: Map<string, IFinanceLine[]>
}): FinanceTableRow[] {
  return lines.flatMap((line) => {
    const rows: FinanceTableRow[] = [
      {
        kind: "line",
        id: line.id,
        line,
      },
    ]

    const hasChildren = (line.children?.length ?? 0) > 0
    if (!hasChildren) return rows

    const forceExpanded = query.length > 0 && rootMatches.has(line.id)
    const isExpanded = expandedLineIds[line.id] || forceExpanded
    if (!isExpanded) return rows

    const detailLines =
      query.length > 0
        ? (childMatchesByParent.get(line.id) ?? line.children ?? [])
        : (line.children ?? [])

    return [
      ...rows,
      ...detailLines.map((detailLine) => ({
        kind: "detail" as const,
        id: `${line.id}:${detailLine.id}`,
        line: detailLine,
        parent: line,
      })),
    ]
  })
}

function getVisibleRangeLabel(monthKeys: string[], allMonths: IFinanceMonth[]) {
  const months = allMonths.filter((month) => monthKeys.includes(month.key))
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

function getDefaultFinanceRange(months: IFinanceMonth[]): DateRange {
  const startIndex = Math.min(DEFAULT_RANGE_START, months.length - 1)
  const endIndex = months.length - 1

  return {
    from: getFinanceMonthDate(months[startIndex].key),
    to: getFinanceMonthEndDate(months[endIndex].key),
  }
}

function getFinanceRangeIndices(
  range: DateRange | undefined,
  months: IFinanceMonth[]
) {
  const fallbackStart = Math.min(DEFAULT_RANGE_START, months.length - 1)
  const fallbackEnd = months.length - 1

  if (!range?.from) {
    return {
      startIndex: fallbackStart,
      endIndex: fallbackEnd,
    }
  }

  const fromKey = format(range.from, "yyyy-MM")
  const toKey = format(range.to ?? range.from, "yyyy-MM")
  const fromIndex = months.findIndex((month) => month.key === fromKey)
  const toIndex = months.findIndex((month) => month.key === toKey)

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

const footerSecondaryLineMeta: Record<
  FinanceSection,
  { lineId: string; label: string; helper: string }
> = {
  all: {
    lineId: "burn",
    label: "净额",
    helper: "经营变动",
  },
  liquidity: {
    lineId: "funding",
    label: "筹资小计",
    helper: "资金流入",
  },
  operating: {
    lineId: "burn",
    label: "净额",
    helper: "经营变动",
  },
  revenue: {
    lineId: "income",
    label: "收入小计",
    helper: "回款",
  },
  funding: {
    lineId: "funding",
    label: "筹资小计",
    helper: "资金流入",
  },
}

/** DataGrid 公共组件文案汉化：只换语言，不改视觉。 */
const GRID_I18N = {
  rowsPerPage: "每页显示",
  paginationInfo: ({ from, to, count }: { from: number; to: number; count: number }) =>
    `${from} – ${to} / ${count} 条`,
  previousPage: "上一页",
  nextPage: "下一页",
  goToPage: (page: number) => `第 ${page} 页`,
  loading: "加载中…",
  empty: "暂无数据",
  allRowsLoaded: "已加载全部记录",
  selectRow: "选择该行",
  selectAll: "全选",
  expandRow: "展开明细",
  collapseRow: "收起明细",
  columnsMenu: "列设置",
  filterSelectedCount: (count: number) => `已选 ${count} 项`,
  filterNoResults: "无匹配结果",
  filterClear: "清除筛选",
}

export function TreasuryGridView({
  lines: sourceLines = TREASURY_LINES,
  summaryMode = false,
  showShareRing = true,
}: {
  /** 外部数据（如采购方式）。不传则用模块自带的资金流水 demo。 */
  lines?: IFinanceLine[]
  /**
   * true = 采购方式构成五列（采购金额/占比/上年同期/同比）；
   * "plan" = 年度计划明细的 planFields 列。两者共用组件但列与页脚完全不同。
   */
  summaryMode?: boolean | "plan"
  /** 汇总模式首列是否显示占比圆环+百分比；默认显示。 */
  showShareRing?: boolean
} = {}) {
  // 真数据从 lines 的 values key 派生月份轴；没传 lines 的 demo 走原常量。
  const months = useMemo(
    () => (sourceLines === TREASURY_LINES ? FINANCE_MONTHS : monthsFromLines(sourceLines)),
    [sourceLines]
  )
  const isMobile = useIsMobile(640)
  const [view, setView] = useState<FinanceView>("actuals")
  const [section, setSection] = useState<FinanceSection>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() =>
    summaryMode || months.length === 0 ? undefined : getDefaultFinanceRange(months)
  )
  const [expandedLineIds, setExpandedLineIds] = useState<
    Record<string, boolean>
  >({})
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 100,
  })

  const resetPagination = useCallback(() => {
    setPagination((current) =>
      current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }
    )
  }, [])

  const visibleRange = useMemo(
    () => getFinanceRangeIndices(dateRange, months),
    [dateRange, months]
  )

  const visibleMonthKeys = useMemo(
    () =>
      months.slice(
        visibleRange.startIndex,
        visibleRange.endIndex + 1
      ).map((month) => month.key),
    [months, visibleRange.endIndex, visibleRange.startIndex]
  )

  const search = searchQuery.trim().toLowerCase()

  const filteredRootLines = useMemo(() => {
    const rootMatches = new Map<string, boolean>()
    const childMatchesByParent = new Map<string, IFinanceLine[]>()

    const lines = sourceLines.filter((line) =>
      section === "all" ? true : line.section === section
    ).filter((line) => {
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
  }, [search, section, sourceLines])

  const paginatedRootLines = useMemo(() => {
    const start = pagination.pageIndex * pagination.pageSize
    return filteredRootLines.lines.slice(start, start + pagination.pageSize)
  }, [filteredRootLines.lines, pagination.pageIndex, pagination.pageSize])

  const tableRows = useMemo(
    () =>
      buildFinanceRows({
        lines: paginatedRootLines,
        query: search,
        expandedLineIds,
        rootMatches: filteredRootLines.rootMatches,
        childMatchesByParent: filteredRootLines.childMatchesByParent,
      }),
    [
      expandedLineIds,
      filteredRootLines.childMatchesByParent,
      paginatedRootLines,
      filteredRootLines.rootMatches,
      search,
    ]
  )

  const expandableLineIds = useMemo(
    () =>
      filteredRootLines.lines
        .filter((line) => (line.children?.length ?? 0) > 0)
        .map((line) => line.id),
    [filteredRootLines.lines]
  )

  const allExpanded =
    expandableLineIds.length > 0 &&
    expandableLineIds.every((lineId) => expandedLineIds[lineId])

  const toggleAllExpanded = useCallback(() => {
    setExpandedLineIds((current) => {
      if (allExpanded) {
        const next = { ...current }
        expandableLineIds.forEach((lineId) => {
          delete next[lineId]
        })
        return next
      }

      return {
        ...current,
        ...Object.fromEntries(
          expandableLineIds.map((lineId) => [lineId, true])
        ),
      }
    })
  }, [allExpanded, expandableLineIds])

  const toggleLineExpanded = useCallback((lineId: string) => {
    setExpandedLineIds((current) => ({
      ...current,
      [lineId]: !current[lineId],
    }))
  }, [])

  const isPlan = summaryMode === "plan"
  const columns = useMemo(
    () =>
      summaryMode
        ? isPlan
          ? createPlanColumns({
              isExpanded: (lineId) => Boolean(expandedLineIds[lineId]),
              onToggleExpanded: toggleLineExpanded,
            })
          : createSummaryColumns({
              view,
              isExpanded: (lineId) => Boolean(expandedLineIds[lineId]),
              onToggleExpanded: toggleLineExpanded,
              showShareRing,
            })
        : createTreasuryColumns({
            view,
            visibleMonthKeys,
            months,
            isExpanded: (lineId) => Boolean(expandedLineIds[lineId]),
            onToggleExpanded: toggleLineExpanded,
          }),
    [expandedLineIds, isPlan, months, showShareRing, summaryMode, toggleLineExpanded, view, visibleMonthKeys]
  )

  const footerLines = useMemo(() => {
    const primaryLine = sourceLines[0]
    const secondaryMeta = footerSecondaryLineMeta[section]
    const secondaryLine = sourceLines.find(
      (line) => line.id === secondaryMeta.lineId
    ) ?? sourceLines[1] ?? sourceLines[0]

    return {
      primaryLine,
      secondaryLine,
      secondaryMeta,
    }
  }, [section, sourceLines])

  const footerContent = useMemo(() => {
    // 采购方式构成没有月份轴，原来的两行月度小计不适用，交给上方统计口径表达。
    if (summaryMode && !isPlan) return null
    if (isPlan) {
      // 年度计划明细：按 planFields 求和，只保留「计划合计」一行 footer。
      const shown = filteredRootLines.lines
      const totalOf = (key: string) =>
        shown.reduce((sum: number, line) => sum + (Number(line.planFields?.[key as keyof typeof line.planFields]) || 0), 0)
      const num = (value: number, digits = 0) =>
        value.toLocaleString("zh-CN", { maximumFractionDigits: digits })
      const valueCells = columns
        .filter((column) => column.id && column.id !== "line")
        .map((column) => {
          const key = column.id!
          const value = totalOf(key)
          const text = key === "unit" || key === "source" ? "—" : key === "amount" || key.endsWith("Amount") ? `${num(value / 1e4, 1)} 万` : num(value, 2)
          return (
            <DataGridTableFootRowCell
              key={key}
              className={cn("text-right", key === "q4" && "bg-muted/20 pr-(--frame-panel-px)")}
            >
              <span className="text-foreground text-sm tabular-nums">{text}</span>
            </DataGridTableFootRowCell>
          )
        })
      return (
        <>
          <DataGridTableFootRow>
            <DataGridTableFootRowCell className="sticky left-0 z-10 bg-[color-mix(in_oklab,var(--muted)_40%,color-mix(in_oklab,var(--muted)_50%,var(--card)))] ps-(--frame-panel-px)">
              <div className="flex flex-col gap-0.5">
                <span className="text-muted-foreground text-xs">计划合计</span>
                <span className="text-sm font-medium">{shown.length} 个类别</span>
              </div>
            </DataGridTableFootRowCell>
            {valueCells}
          </DataGridTableFootRow>
        </>
      )
    }

    const primaryLine = footerLines.primaryLine
    const secondaryLine = footerLines.secondaryLine

    if (!primaryLine || !secondaryLine) return null

    return (
      <>
        {/* Table */}
        <DataGridTableFootRow>
          <DataGridTableFootRowCell className="ps-(--frame-panel-px)">
            <div className="flex flex-col gap-0.5">
              <span className="text-muted-foreground text-xs">
                采购方式小结
              </span>
              <span className="text-sm font-medium">采购方式构成</span>
            </div>
          </DataGridTableFootRowCell>
          {visibleMonthKeys.map((monthKey, index) => {
            const isLatestVisibleMonth = index === visibleMonthKeys.length - 1

            return (
              <DataGridTableFootRowCell
                key={`cash-${monthKey}`}
                className={cn(
                  "text-right",
                  isLatestVisibleMonth && "bg-muted/20 pr-(--frame-panel-px)"
                )}
              >
                <div className="flex flex-col items-end gap-0.5">
                  <span className="text-muted-foreground text-xs">
                    {view === "variance" ? "本期 vs 上期" : "月末合计"}
                  </span>
                  <span className="text-foreground text-sm tabular-nums">
                    {formatFinanceCurrency(
                      getFinanceDisplayValue(primaryLine, monthKey, view)
                    )}
                  </span>
                </div>
              </DataGridTableFootRowCell>
            )
          })}
        </DataGridTableFootRow>
        <DataGridTableFootRow>
          <DataGridTableFootRowCell className="ps-(--frame-panel-px)">
            <div className="flex flex-col gap-0.5">
              <span className="text-muted-foreground text-xs">
                可见 {filteredRootLines.lines.length} 项
              </span>
              <span className="text-sm font-medium">
                {footerLines.secondaryMeta.label}
              </span>
            </div>
          </DataGridTableFootRowCell>
          {visibleMonthKeys.map((monthKey, index) => {
            const isLatestVisibleMonth = index === visibleMonthKeys.length - 1

            return (
              <DataGridTableFootRowCell
                key={`secondary-${monthKey}`}
                className={cn(
                  "text-right",
                  isLatestVisibleMonth && "bg-muted/20 pr-(--frame-panel-px)"
                )}
              >
                <div className="flex flex-col items-end gap-0.5">
                  <span className="text-muted-foreground text-xs">
                    {footerLines.secondaryMeta.helper}
                  </span>
                  <span className="text-foreground text-sm tabular-nums">
                    {formatFinanceCurrency(
                      getFinanceDisplayValue(secondaryLine, monthKey, view)
                    )}
                  </span>
                </div>
              </DataGridTableFootRowCell>
            )
          })}
        </DataGridTableFootRow>
      </>
    )
  }, [columns, filteredRootLines.lines, footerLines, isPlan, summaryMode, view, visibleMonthKeys])

  const table = useTable({
    features: dataGridFeatures,
    data: tableRows,
    columns,
    getRowId: (row) => row.id,
    manualPagination: true,
    pageCount: Math.ceil(filteredRootLines.lines.length / pagination.pageSize),
    state: {
      pagination,
    },
    onPaginationChange: setPagination,
  })

  const visibleMonthCount = visibleRange.endIndex - visibleRange.startIndex + 1
  const canShiftBack = visibleRange.startIndex > 0
  const canShiftForward = visibleRange.endIndex < months.length - 1

  const shiftVisibleRange = useCallback(
    (delta: number) => {
      setDateRange((current) => {
        const currentRange = getFinanceRangeIndices(current, months)
        const maxStart = Math.max(0, months.length - visibleMonthCount)
        const nextStart = Math.max(
          0,
          Math.min(maxStart, currentRange.startIndex + delta)
        )
        const nextEnd = Math.min(
          months.length - 1,
          nextStart + visibleMonthCount - 1
        )

        return {
          from: getFinanceMonthDate(months[nextStart].key),
          to: getFinanceMonthEndDate(months[nextEnd].key),
        }
      })
      resetPagination()
    },
    [months, resetPagination, visibleMonthCount]
  )

  const handleRangePick = useCallback(
    (nextRange: DateRange | undefined) => {
      if (!nextRange?.from) {
        setDateRange(getDefaultFinanceRange(months))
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
    [months, resetPagination]
  )

  const emptyMessage = "当前视图没有匹配的采购明细，请调整筛选或搜索条件。"

  return (
    <TooltipProvider delay={200}>
      {/* Table */}
      <DataGrid
        table={table}
        recordCount={filteredRootLines.lines.length}
        emptyMessage={emptyMessage}
        i18n={{ labels: GRID_I18N }}
        tableLayout={{
          dense: true,
          footerBackground: true,
          columnsResizable: true,
        }}
      >
        <Frame dense variant="default" spacing="sm" className="w-full">
          <FrameHeader className="flex-row items-center justify-between gap-3">
            {/* 副标题取消后，把「共 N 项」并到标题旁，计数不丢。 */}
            <div className="flex min-w-0 items-center gap-2.5">
              <IconTile size="sm" aria-hidden="true">
                <ClipboardList />
              </IconTile>
              <div className="flex min-w-0 items-center gap-2">
                <FrameTitle className="text-balance">
                  {isPlan ? "计划明细" : "采购方式构成"}
                </FrameTitle>
                <span className="text-muted-foreground text-xs tabular-nums">
                  共 {filteredRootLines.lines.length} 项
                </span>
              </div>
            </div>

            {summaryMode ? null : (
              <Button type="button">
                <PlusIcon className="size-4" aria-hidden="true" />
                新增记录
              </Button>
            )}
          </FrameHeader>

          <FramePanel
            data-summary-grid={summaryMode ? "" : undefined}
            className="bg-card p-0! shadow-none!"
          >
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
                      className="px-0 pt-0 pb-(--frame-panel-header-py) text-sm"
                    >
                      {tab.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              {expandableLineIds.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  // 汇总模式去掉了左侧说明，按钮自己靠右，别贴着左边。
                  className={summaryMode ? "ms-auto" : undefined}
                  onClick={toggleAllExpanded}
                >
                  {allExpanded ? "全部收起" : "全部展开"}
                </Button>
              ) : null}
            </div>

            <Separator />

            <div className="flex flex-wrap items-center justify-between gap-2 px-(--frame-panel-header-px) py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <InputGroup className="w-full min-w-52 sm:w-[260px]">
                  <InputGroupAddon align="inline-start">
                    <SearchIcon className="text-muted-foreground size-4" aria-hidden="true" />
                  </InputGroupAddon>
                  <InputGroupInput
                    value={searchQuery}
                    onChange={(event) => {
                      setSearchQuery(event.target.value)
                      resetPagination()
                    }}
                    placeholder={isPlan ? "搜索类别或物料" : "搜索采购方式或品类"}
                    aria-label={isPlan ? "搜索类别或物料" : "搜索采购方式或品类"}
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

                {summaryMode ? null : (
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
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {summaryMode ? null : (
                <ButtonGroup>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="上一个月区间"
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
                            {getVisibleRangeLabel(visibleMonthKeys, months)}
                          </span>
                          <CalendarIcon className="text-muted-foreground/80 group-hover/pick-date:text-foreground shrink-0 transition-colors" aria-hidden="true" />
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
                              before: getFinanceMonthDate(months[0].key),
                              after: getFinanceMonthEndDate(
                                months[months.length - 1].key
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
                    aria-label="下一个月区间"
                    disabled={!canShiftForward}
                    onClick={() => shiftVisibleRange(visibleMonthCount)}
                  >
                    <ChevronRightIcon aria-hidden="true" />
                  </Button>
                </ButtonGroup>
                )}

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
            </div>

            <Separator />

            {isMobile && (summaryMode === true || isPlan) ? (
              isPlan ? (
                <MobilePlanCards
                  lines={paginatedRootLines}
                  expandedIds={expandedLineIds}
                  onToggle={toggleLineExpanded}
                  search={search}
                  rootMatches={filteredRootLines.rootMatches}
                />
              ) : (
                <MobileMethodCards
                  lines={paginatedRootLines}
                  showShareRing={showShareRing}
                  expandedIds={expandedLineIds}
                  onToggle={toggleLineExpanded}
                  search={search}
                  rootMatches={filteredRootLines.rootMatches}
                />
              )
            ) : (
              <>
                <DataGridScrollArea>
                  <DataGridTable footerContent={footerContent} />
                </DataGridScrollArea>

                <Separator />

                <FrameFooter>
                  <DataGridPagination />
                </FrameFooter>
              </>
            )}
          </FramePanel>
        </Frame>
      </DataGrid>
    </TooltipProvider>
  )
}
