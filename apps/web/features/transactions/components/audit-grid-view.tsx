"use client"

// Reads the TanStack table instance directly, which React Compiler cannot see.
"use no memo"

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react"
import { Badge } from "@/components/reui/badge"
import {
  DataGrid,
  dataGridFeatures,
  getColumnHeaderLabel,
} from "@/components/reui/data-grid/data-grid"
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import { Filters } from "@/components/reui/filters/filters"
import { countFilterRules } from "@/components/reui/filters/filters-query"
import { type FilterQuery } from "@/components/reui/filters/filters-types"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import {
  useTable,
  type ColumnDef,
  type ColumnVisibilityState,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from "@/components/ui/field"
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
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useIsMobile } from "@/hooks/use-mobile"
import { Building2, LayoutGrid, List } from "lucide-react"
import { Detached, type DetachedState } from "@/hooks/use-detached-state"

import { COMPACT_OPERATORS } from "./audit-filter-core"
import { withReview } from "./audit-query"
import {
  createAuditColumns,
  CurrentEventContext,
  NEW_ENTRY,
  type AuditRowAction,
  type EntrySheetState,
} from "./columns"
import { useCopyFeedback } from "./copy-token"
import type {
  AuditEvent,
  SavedView,
  SupplierSaved,
  TimeRange,
} from "./data-types"
import { type EntryDraft } from "./entry-draft"
import { SupplierCards, SupplierCompactList } from "./supplier-cards-view"
import { exportSupplierCsv } from "./supplier-export"
import {
  SUPPLIER_FILTER_FIELDS,
  SUPPLIER_FILTER_LABELS,
  SUPPLIER_OPERATOR_LABELS,
  SUPPLIER_VIEWS_MENU_LABELS,
} from "./supplier-filters"
import { SUPPLIER_DATA_GRID_I18N } from "./supplier-i18n"
import type { EventSheetProps } from "./supplier-event-sheet"
import { UI_ICONS } from "./icons"
import { DotSeparator, FIELD_LABEL_LINE } from "./value-faces"
import { ViewsMenu } from "./views-menu"

type Density = "compact" | "comfortable"

const DENSITY_OPTIONS: { value: Density; label: string }[] = [
  { value: "compact", label: "紧凑" },
  { value: "comfortable", label: "宽松" },
]

const isDensity = (value: unknown): value is Density =>
  value === "compact" || value === "comfortable"

/** Secondary context starts hidden; 列设置 brings each column back. */
const DEFAULT_VISIBILITY: ColumnVisibilityState = {
  request: false,
  session: false,
  auth: false,
  cluster: false,
  review: false,
}

function NoMatchingEvents({
  canWiden,
  onClear,
  onWiden,
  supplierView = false,
}: {
  canWiden: boolean
  onClear: () => void
  onWiden: () => void
  supplierView?: boolean
}) {
  return (
    <Empty className="py-10">
      <EmptyHeader>
        <EmptyMedia variant="icon">{UI_ICONS.searchX}</EmptyMedia>
        <EmptyTitle>
          {supplierView ? "没有匹配的供应商" : "没有匹配的记录"}
        </EmptyTitle>
        <EmptyDescription>
          {supplierView
            ? "试试调整搜索或筛选条件"
            : "Nothing in this window matches these filters."}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center gap-2">
        <Button type="button" variant="outline" onClick={onClear}>
          {supplierView ? "清空筛选" : "Clear filters"}
        </Button>
        {canWiden && !supplierView ? (
          <Button type="button" variant="ghost" onClick={onWiden}>
            Show 30d
          </Button>
        ) : null}
      </EmptyContent>
    </Empty>
  )
}

type AuditGridViewProps = {
  /** 外部列覆盖（如供应商明细表）；不传则沿用审计日志默认列。 */
  columnsOverride?: ColumnDef<DataGridFeatures, AuditEvent>[]
  gridEvents: AuditEvent[]
  /** The whole log, for the sheet's correlation tab. */
  allEvents: AuditEvent[]
  selectedEvents: AuditEvent[]
  isLoading: boolean
  appliedRange: TimeRange
  pagination: PaginationState
  setPagination: Dispatch<SetStateAction<PaginationState>>
  rowSelection: RowSelectionState
  setRowSelection: Dispatch<SetStateAction<RowSelectionState>>
  views: SavedView[]
  activeView: SavedView
  viewEdited: boolean
  viewCounts: Map<string, number>
  onSelectView: (id: string) => void
  onSaveView: (name: string) => void
  onResetView: () => void
  onDeleteView: (view: SavedView) => void
  query: FilterQuery
  onQueryChange: (query: FilterQuery) => void
  search: string
  onSearchChange: (search: string) => void
  /** Toolbar Clear: back to All events. */
  onClearFilters: () => void
  /** Empty state: All events, and the search and bucket cleared too. */
  onClearAll: () => void
  /** Empty state: widen the window to 30 days. */
  onWidenRange: () => void
  onNarrow: (field: "actor" | "resource", value: string) => void
  onToggleReview: (event: AuditEvent) => void
  onBulkReview: (ids: string[]) => void
  /** Whether an event passes the applied filters, search and bucket. */
  matchesGrid: (event: AuditEvent) => boolean
  /** The entry sheet's state: read where the sheet is drawn and by the row
   *  it marks, never by the grid. */
  sheet: DetachedState<EntrySheetState>
  onOpenEvent: (id: string) => void
  onSheetOpenChange: (open: boolean) => void
  /** The number a new entry will take. */
  nextEntryNumber: number
  /** 供应商页启用「列表/表格 ↔ 卡片」切换（台账页不传，保持原表格）。 */
  supplierView?: boolean
  /** 只读页（供应商档案）不渲染「新增」按钮；默认渲染，台账页行为不变。 */
  showNewEntry?: boolean
  /** 供应商抽屉是否显示「编辑」（写操作试点，仅 admin）。 */
  canEditSupplier?: boolean
  /** 列表标题栏右侧的额外操作入口（仅供应商页传）。 */
  headerActions?: ReactNode
  /** 供应商保存成功后回写列表（抽屉与表格立即回显）。 */
  onSupplierSaved?: (updated: SupplierSaved) => void
  /** 供应商删除成功后从本地列表移除该行。 */
  onSupplierDeleted?: (id: string) => void
  /** 抽屉内资质/别名变更后重新拉取该供应商最新明细并回写本地列表。 */
  onSupplierRefresh?: (id: string) => Promise<void> | void
  /** 侧边抽屉组件：供应商页注入轻量 SupplierEventSheet，避免静态拖入 shiki。 */
  SheetComponent: ComponentType<EventSheetProps>
  onNewEntry: () => void
  onEditEntry: (id: string) => void
  onSaveEntry: (draft: EntryDraft) => void
  onCancelEntry: () => void
}

// The pager's page buttons sit at the footer's right edge, placed by their
// own width. A slow device paints before the last of them has arrived, and
// the first then stepped left as the rest landed (200px at 20x CPU, on
// Transactions). The footer shows once its last node, the marker that ends
// it, is in the document, as the app header's actions do.
const PAGER_AWAIT_WHOLE = "[&:not(:has(>[data-pager-end]))]:invisible"
/** The marker PAGER_AWAIT_WHOLE waits for. Not rendered, so it takes no gap. */
const PAGER_END = <span data-pager-end hidden />

// The views menu and the display settings sit at the header's right edge,
// placed by their own width. A slow device paints before the second has
// arrived, and the first then stepped left as it landed (184px at 20x CPU).
// The pair shows once its last node, the marker that ends it, is in the
// document, as the app header's actions do.
const TOOLS_AWAIT_WHOLE = "[&:not(:has(>[data-tools-end]))]:invisible"
/** The marker TOOLS_AWAIT_WHOLE waits for. Not rendered, so it takes no gap. */
const TOOLS_END = <span data-tools-end hidden />

/** No store to subscribe to; only distinguishes SSR from the mounted client. */
const NOOP_SUBSCRIBE = () => () => {}

export function AuditGridView({
  columnsOverride,
  gridEvents,
  allEvents,
  selectedEvents,
  isLoading,
  appliedRange,
  pagination,
  setPagination,
  rowSelection,
  setRowSelection,
  views,
  activeView,
  viewEdited,
  viewCounts,
  onSelectView,
  onSaveView,
  onResetView,
  onDeleteView,
  query,
  onQueryChange,
  search,
  onSearchChange,
  onClearFilters,
  onClearAll,
  onWidenRange,
  onNarrow,
  onToggleReview,
  onBulkReview,
  matchesGrid,
  sheet,
  onOpenEvent,
  onSheetOpenChange,
  nextEntryNumber,
  supplierView = false,
  showNewEntry = true,
  canEditSupplier = false,
  headerActions,
  onSupplierSaved,
  onSupplierDeleted,
  onSupplierRefresh,
  SheetComponent,
  onNewEntry,
  onEditEntry,
  onSaveEntry,
  onCancelEntry,
}: AuditGridViewProps) {
  const newEntryRef = useRef<HTMLButtonElement>(null)
  // 供应商页默认按名称拼音升序，表头显示排序箭头，点其他列可切换。
  const [sorting, setSorting] = useState<SortingState>(
    supplierView ? [{ id: "name", desc: false }] : [{ id: "time", desc: true }]
  )
  const [columnVisibility, setColumnVisibility] =
    useState<ColumnVisibilityState>(DEFAULT_VISIBILITY)
  const [density, setDensity] = useState<Density>("compact")
  // 供应商页视图切换：默认按宽度（≥1024 列表/表格，<1024 卡片）；
  // 用户手动切过后以手动为准，resize 不再改回。
  const isMobile = useIsMobile(1024)
  // View mode depends on matchMedia, so SSR always renders "list". Hold the
  // view area until mount to avoid a list -> cards flash on phone/iPad.
  const viewReady = useSyncExternalStore(
    NOOP_SUBSCRIBE,
    () => true,
    () => false
  )
  const [manualView, setManualView] = useState<"list" | "cards" | null>(null)
  const viewMode = manualView ?? (isMobile ? "cards" : "list")
  const showCards = supplierView && viewMode === "cards"
  const showCompactList = supplierView && viewMode === "list" && isMobile
  const showTable = !showCards && !showCompactList
  const searchRef = useRef<HTMLInputElement>(null)
  const bulkCopy = useCopyFeedback(
    supplierView
      ? { failedTitle: "复制失败", failedDescription: "浏览器阻止了剪贴板访问，请重试。" }
      : undefined
  )

  const ruleCount = countFilterRules(query)
  const actorCount = new Set(gridEvents.map((event) => event.actorId)).size
  const selectedIds = Object.keys(rowSelection).filter((id) => rowSelection[id])
  // 供应商页已去掉复选框列，台账页仍靠勾选驱动批量条。
  const showBulkBar = !supplierView && selectedIds.length > 0
  const unreviewedSelected = selectedEvents.filter(
    (event) => !event.reviewedBy
  ).length

  const handleRowAction = useCallback(
    (action: AuditRowAction, event: AuditEvent) => {
      if (action === "view") onOpenEvent(event.id)
      else if (action === "edit") onEditEntry(event.id)
      else if (action === "filterActor") onNarrow("actor", event.actorId)
      else if (action === "resourceHistory")
        onNarrow("resource", event.resource.name)
      else onToggleReview(event)
    },
    [onNarrow, onOpenEvent, onEditEntry, onToggleReview]
  )

  /** Once the sheet has closed: the row of an entry just added, New Entry
   *  when no row opened the sheet, and otherwise the sheet's own return to
   *  what opened it. The row is looked up then, after the grid has drawn it. */
  function finalFocus(): HTMLElement | boolean {
    const target = sheet.get().focusAfterClose
    if (!target) return true
    if (target === NEW_ENTRY) return newEntryRef.current ?? true
    return (
      document.querySelector<HTMLElement>(
        `button[aria-label$=", open ${target}"]`
      ) ??
      newEntryRef.current ??
      true
    )
  }

  const columns = useMemo(
    () =>
      columnsOverride ??
      createAuditColumns({
        onOpen: onOpenEvent,
        onAction: handleRowAction,
      }),
    [columnsOverride, onOpenEvent, handleRowAction]
  )

  const table = useTable({
    features: dataGridFeatures,
    data: gridEvents,
    columns,
    getRowId: (row) => row.id,
    state: { sorting, pagination, columnVisibility, rowSelection },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    // Reviews must not bounce the reader back to page one; resets are explicit.
    autoResetPageIndex: false,
    // Pinning as an ordering lock only; the sticky affordance stays off.
    initialState: {
      columnPinning: {
        start: supplierView ? [] : ["select", "time"],
        end: ["actions"],
      },
    },
  })

  // 卡片/紧凑列表与表格共用同一排序+分页后的当前页（切换视图保留排序与页码）
  const pageEvents = table.getRowModel().rows.map((row) => row.original)

  // Sorted and filtered, before pagination: the sheet steps through all of it.
  const orderedIds = table.getPrePaginatedRowModel().rows.map((row) => row.id)
  /** Where an entry stands in those rows; -1 once it is no longer a record. */
  const indexOf = (id: string) =>
    allEvents.some((event) => event.id === id) ? orderedIds.indexOf(id) : -1

  function openAt(index: number) {
    const id = orderedIds[index]
    if (!id) return
    const page = Math.floor(index / pagination.pageSize)
    if (page !== pagination.pageIndex)
      setPagination((current) => ({ ...current, pageIndex: page }))
    onOpenEvent(id)
  }

  /** Triage: an event that leaves the filters hands the sheet to its neighbour. */
  function handleSheetReview(event: AuditEvent) {
    const after = withReview(event, !event.reviewedBy)
    const sheetIndex = indexOf(sheet.get().retainedId)
    onToggleReview(event)
    if (sheetIndex < 0 || matchesGrid(after)) return
    const next = orderedIds[sheetIndex + 1]
    const previous = orderedIds[sheetIndex - 1]
    if (next) {
      // The neighbour slides into the reviewed event's slot.
      const page = Math.floor(sheetIndex / pagination.pageSize)
      setPagination((current) => ({ ...current, pageIndex: page }))
      onOpenEvent(next)
    } else if (previous) {
      const page = Math.floor((sheetIndex - 1) / pagination.pageSize)
      setPagination((current) => ({ ...current, pageIndex: page }))
      onOpenEvent(previous)
    } else {
      onSheetOpenChange(false)
    }
  }

  function clearSearch() {
    onSearchChange("")
    searchRef.current?.focus()
  }

  return (
    <CurrentEventContext.Provider value={sheet}>
      <DataGrid
        table={table}
        recordCount={gridEvents.length}
        isLoading={isLoading}
        loadingMode="skeleton"
        i18n={supplierView ? SUPPLIER_DATA_GRID_I18N : undefined}
        onRowClick={(event) => onOpenEvent(event.id)}
        emptyMessage={
          <NoMatchingEvents
            canWiden={appliedRange !== "30d"}
            onClear={onClearAll}
            onWiden={onWidenRange}
            supplierView={supplierView}
          />
        }
        tableLayout={{ dense: density === "compact", columnsVisibility: true }}
        tableClassNames={{
          edgeCell:
            "first:ps-(--frame-panel-header-px) last:pe-(--frame-panel-header-px)",
          bodyRow: "[&:has([aria-current=true])]:bg-muted/50",
        }}
      >
        <Frame dense variant="default" spacing="default" className="w-full">
          <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3 max-sm:gap-x-1 max-sm:px-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <IconTile size="sm" aria-hidden="true">
                <Building2 />
              </IconTile>
              <div className="flex min-w-0 flex-col gap-px">
                <FrameTitle>{supplierView ? "供应商列表" : "记录"}</FrameTitle>
                {supplierView ? null : (
                  <FrameDescription className="text-xs">
                    <span
                      role="status"
                      className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums"
                    >
                      <span>
                        {gridEvents.length} 条
                      </span>
                      <DotSeparator />
                      <span>
                        {actorCount} 位经办人
                      </span>
                    </span>
                  </FrameDescription>
                )}
              </div>
            </div>

            <div
              className={cn(
                "ms-auto flex min-w-0 shrink-0 items-center gap-2 max-sm:gap-1",
                TOOLS_AWAIT_WHOLE
              )}
            >
              <ViewsMenu
                views={views}
                activeView={activeView}
                edited={viewEdited}
                counts={viewCounts}
                onSelectView={onSelectView}
                onSaveView={onSaveView}
                onResetView={onResetView}
                onDeleteView={onDeleteView}
                labels={supplierView ? SUPPLIER_VIEWS_MENU_LABELS : undefined}
              />

              {/* Display settings */}
              <Popover>
                <PopoverTrigger
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      aria-label="显示设置"
                    />
                  }
                >
                  {UI_ICONS.settings}
                  <span className="max-sm:sr-only">列设置</span>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className={cn("w-64", FIELD_LABEL_LINE)}
                >
                  <FieldSet className="gap-3">
                    <FieldLegend variant="label">表格</FieldLegend>
                    <FieldGroup className="gap-3">
                      <Field orientation="horizontal">
                        <FieldLabel htmlFor="devops-2-density">
                          密度
                        </FieldLabel>
                        <Select
                          value={density}
                          items={DENSITY_OPTIONS}
                          onValueChange={(next) => {
                            if (isDensity(next)) setDensity(next)
                          }}
                        >
                          <SelectTrigger
                            id="devops-2-density"
                            size="sm"
                            className="w-36"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent
                            align="start"
                            alignItemWithTrigger={false}
                          >
                            <SelectGroup>
                              {DENSITY_OPTIONS.map((option) => (
                                <SelectItem
                                  key={option.value}
                                  value={option.value}
                                >
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                    </FieldGroup>
                  </FieldSet>
                  <FieldSeparator />
                  <FieldSet className="gap-3">
                    <FieldLegend variant="label">列</FieldLegend>
                    <FieldGroup className="gap-3">
                      {table
                        .getAllLeafColumns()
                        .filter((column) => column.getCanHide())
                        .map((column) => (
                          <Field key={column.id} orientation="horizontal">
                            <FieldLabel
                              htmlFor={`devops-2-column-${column.id}`}
                            >
                              {getColumnHeaderLabel(column)}
                            </FieldLabel>
                            <Switch
                              id={`devops-2-column-${column.id}`}
                              size="sm"
                              checked={column.getIsVisible()}
                              onCheckedChange={(checked) =>
                                column.toggleVisibility(checked)
                              }
                            />
                          </Field>
                        ))}
                    </FieldGroup>
                  </FieldSet>
                </PopoverContent>
              </Popover>

              {/* Add: the page's one primary button, as New Invoice and New
                  Line are on the pages that hold records. Its glyph alone
                  below sm, as 列设置' label goes there. */}
              {showNewEntry ? (
                <Button ref={newEntryRef} type="button" onClick={onNewEntry}>
                  {UI_ICONS.plus}
                  <span className="max-sm:sr-only">新增供应商</span>
                </Button>
              ) : null}

              {/* 视图切换固定在标题栏最右（列设置之后），列表/卡片两态位置不跳。 */}
              {supplierView ? (
                <ToggleGroup
                  multiple={false}
                  value={[viewMode]}
                  onValueChange={(value: string[]) => {
                    const next = value[0]
                    if (next === "list" || next === "cards") setManualView(next)
                  }}
                  variant="outline"
                  size="lg"
                  spacing={0}
                  aria-label="切换视图"
                >
                  <ToggleGroupItem
                    value="list"
                    aria-label="列表视图"
                    title="列表视图"
                  >
                    <List aria-hidden="true" />
                    <span className="whitespace-nowrap max-sm:sr-only">列表</span>
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="cards"
                    aria-label="卡片视图"
                    title="卡片视图"
                  >
                    <LayoutGrid aria-hidden="true" />
                    <span className="whitespace-nowrap max-sm:sr-only">卡片</span>
                  </ToggleGroupItem>
                </ToggleGroup>
              ) : null}
              {headerActions}
              {TOOLS_END}
            </div>
          </FrameHeader>

          <FramePanel className="p-0">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-2 px-(--frame-panel-header-px) py-(--frame-panel-header-py)">
              <InputGroup className="min-w-0 flex-1 sm:max-w-64">
                <InputGroupAddon align="inline-start">
                  {UI_ICONS.search}
                </InputGroupAddon>
                <InputGroupInput
                  ref={searchRef}
                  placeholder="搜索供应商、联系人、地址"
                  aria-label={
                    supplierView ? "搜索供应商、联系人、地址" : "搜索记录"
                  }
                  value={search}
                  onChange={(event) => onSearchChange(event.target.value)}
                />
                {search.length > 0 ? (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      aria-label="清除搜索"
                      size="icon-xs"
                      onClick={clearSearch}
                    >
                      {UI_ICONS.close}
                    </InputGroupButton>
                  </InputGroupAddon>
                ) : null}
              </InputGroup>

              {/* Own trigger, so it can go icon-only below sm. The bar fills the row:
                  chips stay by search, the trigger takes the trailing edge. */}
              <Filters
                fields={SUPPLIER_FILTER_FIELDS}
                query={query}
                onQueryChange={onQueryChange}
                size="default"
                labels={supplierView ? SUPPLIER_FILTER_LABELS : undefined}
                operatorLabels={
                  supplierView
                    ? SUPPLIER_OPERATOR_LABELS
                    : COMPACT_OPERATORS
                }
                className="min-w-0 sm:flex-1"
                trigger={
                  <Button
                    type="button"
                    variant="outline"
                    className="ms-auto"
                    aria-label={
                      ruleCount > 0
                        ? `筛选，${ruleCount} 个条件`
                        : "筛选"
                    }
                  >
                    {UI_ICONS.filter}
                    <span className="max-sm:sr-only">筛选</span>
                    {ruleCount > 0 ? (
                      <Badge
                        variant="outline"
                        radius="full"
                        className="tabular-nums"
                      >
                        {ruleCount}
                      </Badge>
                    ) : null}
                  </Button>
                }
              />

              {ruleCount > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  onClick={onClearFilters}
                >
                  {UI_ICONS.filterClear}
                  {supplierView ? "清空筛选" : "Clear"}
                </Button>
              ) : null}
            </div>

            {showBulkBar ? (
              <>
                <Separator />
                {/* Bulk bar: the row checkboxes exist to drive this. */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/40 px-(--frame-panel-header-px) py-2">
                  <span className="text-sm font-medium text-foreground tabular-nums">
                    {supplierView
                      ? `已选 ${selectedIds.length} 项`
                      : `${selectedIds.length} selected`}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {!supplierView ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={unreviewedSelected === 0}
                        onClick={() => onBulkReview(selectedIds)}
                      >
                        {UI_ICONS.review}
                        Mark reviewed
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => bulkCopy.copy(selectedIds.join("\n"))}
                    >
                      {bulkCopy.copied ? UI_ICONS.check : UI_ICONS.copy}
                      {bulkCopy.copied ? "已复制" : "复制编号"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => exportSupplierCsv(selectedEvents)}
                    >
                      {UI_ICONS.download}
                      导出
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setRowSelection({})}
                    >
                      清除选择
                    </Button>
                  </div>
                </div>
              </>
            ) : null}

            <Separator />

            {supplierView && !viewReady ? (
              <div className="min-h-64" aria-hidden="true" />
            ) : showTable ? (
              <DataGridScrollArea>
                <DataGridTable />
              </DataGridScrollArea>
            ) : isLoading ? (
              <div
                className={
                  showCards
                    ? "grid grid-cols-1 gap-2.5 py-2.5 lg:grid-cols-3 lg:gap-3 lg:p-3"
                    : "flex flex-col"
                }
              >
                {Array.from({ length: showCards ? 6 : 5 }).map((_, index) => (
                  <Skeleton
                    key={index}
                    className={
                      showCards
                        ? "h-46 rounded-xl"
                        : "h-11 w-full rounded-none"
                    }
                  />
                ))}
              </div>
            ) : pageEvents.length === 0 ? (
              <NoMatchingEvents
                canWiden={appliedRange !== "30d"}
                onClear={onClearAll}
                onWiden={onWidenRange}
                supplierView={supplierView}
              />
            ) : showCards ? (
              <SupplierCards events={pageEvents} onOpen={onOpenEvent} />
            ) : (
              <SupplierCompactList
                events={pageEvents}
                onOpen={onOpenEvent}
              />
            )}

            <Separator />

            <FrameFooter className={PAGER_AWAIT_WHOLE}>
              <DataGridPagination
                sizes={[10, 20, 50]}
                info="{from} - {to} / 共 {count} 条"
              />
              {PAGER_END}
            </FrameFooter>
          </FramePanel>
        </Frame>
      </DataGrid>

      <Detached state={sheet}>
        {({ retainedId, open, form }) => {
          const sheetEvent =
            allEvents.find((event) => event.id === retainedId) ?? null
          const sheetIndex = indexOf(retainedId)
          return (
            <SheetComponent
              event={sheetEvent}
              open={open && (sheetEvent !== null || form?.mode === "create")}
              onOpenChange={onSheetOpenChange}
              form={form}
              canEditSupplier={canEditSupplier}
              onSupplierSaved={onSupplierSaved}
              onSupplierDeleted={onSupplierDeleted}
              onSupplierRefresh={onSupplierRefresh}
              nextEntryNumber={nextEntryNumber}
              onEdit={(event) => onEditEntry(event.id)}
              onSaveEntry={onSaveEntry}
              onCancelEntry={onCancelEntry}
              finalFocus={finalFocus}
              index={sheetIndex}
              total={orderedIds.length}
              onStep={(direction) => openAt(sheetIndex + direction)}
              events={allEvents}
              onOpenEvent={onOpenEvent}
              onToggleReview={handleSheetReview}
              onResourceHistory={(event) => {
                onNarrow("resource", event.resource.name)
                onSheetOpenChange(false)
              }}
            />
          )
        }}
      </Detached>
    </CurrentEventContext.Provider>
  )
}
