"use client"

// ReUI solution-dev-ops-2 (Infra Audit Log), relocated to
// features/transactions/ as Margin's Transactions page. Markup, classes,
// motion and behaviour are the block's; its data and copy are Margin's
// ledger (docs/PAGES.md lists what changed).

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react"
import { useOpenRequest } from "@/components/app-shell/open-requests"
import { type FilterQuery } from "@/components/reui/filters/filters-types"
import {
  type ColumnDef,
  type PaginationState,
  type RowSelectionState,
} from "@tanstack/react-table"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { gradeOfCategory } from "@pcn/contracts"
import { toast } from "sonner"

import { TooltipProvider } from "@/components/ui/tooltip"
import { useDetachedState } from "@/hooks/use-detached-state"

import {
  activeRulesKey,
  ALL_EVENTS_VIEW_ID,
  BUILT_IN_VIEWS,
  EMPTY_FILTER_QUERY,
  matchesAuditFilters,
  OPEN_DENIALS_VIEW_ID,
  withRule,
} from "./audit-filters"
import { AuditGridView } from "./audit-grid-view"
import {
  inPriorRange,
  inRange,
  inSpan,
  matchesSearch,
  withReview,
  type BucketSpan,
} from "./audit-query"
import { NEW_ENTRY, type EntrySheetState } from "./columns"
import {
  ACTORS,
  CURRENT_REVIEWER,
  ENTITY_BOOKS,
  EVENTS,
  formatMoney,
  type AuditEvent,
  type Outcome,
  type SavedView,
  type TimeRange,
} from "./data"
import {
  editEntry,
  entryFromDraft,
  highestEntryNumber,
  type EntryDraft,
} from "./entry-draft"
import { TOAST_SUCCESS_ICON } from "./icons"
import { publishRangeControls } from "./range-controls"
import { SignalRow } from "./signal-row"
import type { SupplierSaved } from "./data-types"
import type { EventSheetProps } from "./supplier-event-sheet"
import { SUPPLIER_VIEWS } from "./supplier-filters"
import { supplierSummaryOf } from "./supplier-summary"

/** The simulated round trip a range, view or filter change waits on. */
const APPLY_DELAY_MS = 400
const UNDO_TOAST_MS = 8000

type ReviewFields = Pick<AuditEvent, "reviewedBy" | "reviewedAt">

/** The seed's highest entry number: new entries count on from it. */
const SEED_ENTRY_NUMBER = highestEntryNumber(EVENTS)

/** "JE-4130, $1,200.00 to 6400 Software": a journal in one toast line. */
const entryLine = (event: AuditEvent) =>
  event.journal
    ? `${event.journal.entry}, ${formatMoney(
        event.journal.amount,
        ENTITY_BOOKS[event.environment].currency
      )} to ${event.journal.debit}`
    : event.id

export type AuditLogProps = {
  /** 外部数据源（如供应商档案映射）。不传则沿用块自带的演示事件。 */
  initialEvents?: AuditEvent[]
  /** 初始搜索词（全局搜索深链 ?q= 用；后续 prop 变化会同步进搜索框）。 */
  initialSearch?: string
  /** 外部列工厂（如供应商明细列）；不传则沿用审计日志默认列。 */
  columnFactory?: (handlers: {
    onOpen: (id: string) => void
  }) => ColumnDef<DataGridFeatures, AuditEvent>[]
  /** 结果口径的中文名（供应商页用定点/非定点/待完善）。 */
  outcomeLabels?: Partial<Record<Outcome, string>>
  /** 用两块业务模块替换审计语义的「趋势图 + 待完善队列」。 */
  signalModules?: { left: ReactNode; right: ReactNode }
  /** 供应商页：列表上方整宽的摘要条带（档案健康度），取代原来的两块面板网格。 */
  summaryStrip?: ReactNode
  /** 只读页不渲染「新增」按钮（供应商档案没有写接口）；默认 true。 */
  showNewEntry?: boolean
  /** 供应商抽屉是否显示「编辑」（写操作试点，仅 admin）。 */
  canEditSupplier?: boolean
  /** 供应商页启用卡片/列表视图切换（台账页保持原表格）。 */
  supplierView?: boolean
  /** 供应商保存成功后回写列表（抽屉与表格立即回显）。 */
  onSupplierSaved?: (updated: SupplierSaved) => void
  /** 供应商页首屏只传摘要；打开抽屉前按需补全明细（失败则直接用摘要打开）。 */
  resolveEventDetail?: (
    event: AuditEvent
  ) => Promise<Partial<NonNullable<AuditEvent["supplier"]>> | null>
}

export function AuditLogBase({
  initialEvents,
  initialSearch,
  columnFactory,
  outcomeLabels,
  signalModules,
  summaryStrip,
  showNewEntry = true,
  canEditSupplier = false,
  supplierView = false,
  onSupplierSaved,
  resolveEventDetail,
  SheetComponent,
}: AuditLogProps & {
  /** 侧边抽屉组件：供应商页传 SupplierEventSheet，审计日志默认传 EventSheet。 */
  SheetComponent: ComponentType<EventSheetProps>
}) {
  const seedEvents = initialEvents ?? EVENTS
  const [events, setEvents] = useState<AuditEvent[]>(seedEvents)

  // 供应商编辑成功：就地更新事件里的供应商字段，抽屉与表格立即回显
  // （块把 events 存在本地 state 里，router.refresh() 不会替换它）。
  const applySupplierSave = useCallback(
    (updated: SupplierSaved) => {
      setEvents((current) =>
        current.map((event) => {
          const supplier = event.supplier
          if (!supplier || supplier.id !== updated.id) return event
          const nextSupplier = {
            ...supplier,
            grade: gradeOfCategory(
              updated.category === "A" || updated.category === "B" || updated.category === "C"
                ? updated.category
                : ""
            ),
            designated: updated.status,
            contact: updated.contact || "—",
            phone: updated.phone || "—",
            address: updated.address || "—",
            materials: updated.materials || "—",
            version: updated.version,
          }
          return {
            ...event,
            summary: supplierSummaryOf(nextSupplier),
            supplier: nextSupplier,
          }
        })
      )
    },
    [setEvents]
  )

  const handleSupplierSaved = useCallback(
    (updated: SupplierSaved) => {
      applySupplierSave(updated)
      onSupplierSaved?.(updated)
    },
    [applySupplierSave, onSupplierSaved]
  )
  const [views, setViews] = useState<SavedView[]>(
    supplierView ? SUPPLIER_VIEWS : BUILT_IN_VIEWS
  )
  const [activeViewId, setActiveViewId] = useState(ALL_EVENTS_VIEW_ID)
  // Controls answer at once; the applied pair is what the grid shows.
  const [query, setQuery] = useState<FilterQuery>(EMPTY_FILTER_QUERY)
  const [appliedQuery, setAppliedQuery] =
    useState<FilterQuery>(EMPTY_FILTER_QUERY)
  const [timeRange, setTimeRange] = useState<TimeRange>("7d")
  const [appliedRange, setAppliedRange] = useState<TimeRange>("7d")
  const [isLoading, setIsLoading] = useState(false)
  const [search, setSearch] = useState(initialSearch ?? "")
  const [bucketSpan, setBucketSpan] = useState<BucketSpan | null>(null)
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  })
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  // The entry sheet. The block kept it in useState here, so opening an entry
  // rendered the log and with it the chart, the queue and the grid, to mark
  // one row. Detached, a write renders the sheet, the queue's few rows and
  // the two cells it changes (hooks/use-detached-state.ts), as on the plan
  // pages, Receivables and Controls. The retained id is seeded so the sheet
  // mounts CLOSED, and kept on close so its exit animates with the content
  // intact.
  const sheet = useDetachedState<EntrySheetState>({
    activeId: null,
    retainedId: EVENTS[0].id,
    open: false,
    form: null,
    focusAfterClose: null,
  })
  // Entry numbers only grow, so an entry added, undone and added again takes
  // a new one, as the Dashboard's invoice numbers do.
  const entrySeq = useRef(SEED_ENTRY_NUMBER)
  const [nextEntryNumber, setNextEntryNumber] = useState(SEED_ENTRY_NUMBER + 1)

  const pendingRef = useRef<number | null>(null)
  const gridRef = useRef<HTMLElement>(null)
  const customViewSeq = useRef(0)
  // Handlers and toast actions outlive their render; they read state here.
  const latestRef = useRef({
    events,
    query,
    timeRange,
    appliedQuery,
    appliedRange,
  })
  useEffect(() => {
    latestRef.current = {
      events,
      query,
      timeRange,
      appliedQuery,
      appliedRange,
    }
  })
  useEffect(() => {
    return () => {
      if (pendingRef.current !== null) window.clearTimeout(pendingRef.current)
    }
  }, [])

  // ── Derived during render ──

  // 供应商页没有时间范围控件：建档时间是真实的 2026-12-07 基线，若仍按
  // 模板时钟（2026-11-04）的 7d 窗口过滤会把 269 家全滤掉；台账页不动。
  const rangeEvents = useMemo(
    () => (supplierView ? events : inRange(events, appliedRange)),
    [events, appliedRange, supplierView]
  )
  const matchesQuery = useCallback(
    (event: AuditEvent) =>
      matchesAuditFilters(event, appliedQuery) && matchesSearch(event, search),
    [appliedQuery, search]
  )
  // The one grid predicate: the rows below and the sheet's triage both read it.
  const matchesGrid = useCallback(
    (event: AuditEvent) =>
      matchesQuery(event) &&
      (!bucketSpan || inSpan(event, bucketSpan, appliedRange)),
    [matchesQuery, bucketSpan, appliedRange]
  )
  const queryEvents = useMemo(
    () => rangeEvents.filter(matchesQuery),
    [rangeEvents, matchesQuery]
  )
  // The same chips over the window before, so the chart compares like with like.
  const priorTotal = useMemo(
    () => inPriorRange(events, appliedRange).filter(matchesQuery).length,
    [events, appliedRange, matchesQuery]
  )
  const gridEvents = useMemo(
    () => (bucketSpan ? queryEvents.filter(matchesGrid) : queryEvents),
    [queryEvents, bucketSpan, matchesGrid]
  )
  // The queue ignores the chips but follows the chart's time selection.
  const deniedInScope = useMemo(
    () =>
      rangeEvents.filter(
        (event) =>
          event.outcome === "denied" &&
          (!bucketSpan || inSpan(event, bucketSpan, appliedRange))
      ),
    [rangeEvents, bucketSpan, appliedRange]
  )
  const deniedQueue = useMemo(
    () => deniedInScope.filter((event) => !event.reviewedBy),
    [deniedInScope]
  )
  const viewCounts = useMemo(
    () =>
      new Map(
        views.map((view) => [
          view.id,
          rangeEvents.filter((event) => matchesAuditFilters(event, view.query))
            .length,
        ])
      ),
    [views, rangeEvents]
  )
  const selectedEvents = useMemo(
    () => events.filter((event) => rowSelection[event.id]),
    [events, rowSelection]
  )

  const activeView =
    views.find((view) => view.id === activeViewId) ?? views[0] ?? BUILT_IN_VIEWS[0]
  const viewEdited = activeRulesKey(query) !== activeRulesKey(activeView.query)

  // A review can empty the last page; land on the new last page instead.
  const lastPage = Math.max(
    0,
    Math.ceil(gridEvents.length / pagination.pageSize) - 1
  )
  if (!isLoading && pagination.pageIndex > lastPage) {
    setPagination({ ...pagination, pageIndex: lastPage })
  }

  const resetPage = useCallback(
    () =>
      setPagination((current) =>
        current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }
      ),
    []
  )

  /** The one skeleton path: range, view, chip, Clear and narrowing changes. */
  const scheduleApply = useCallback(
    (next: { query?: FilterQuery; range?: TimeRange }) => {
      const latest = latestRef.current
      const nextQuery = next.query ?? latest.query
      const nextRange = next.range ?? latest.timeRange
      if (next.query) setQuery(next.query)
      if (next.range) setTimeRange(next.range)
      latestRef.current = { ...latest, query: nextQuery, timeRange: nextRange }

      if (pendingRef.current !== null) {
        window.clearTimeout(pendingRef.current)
        pendingRef.current = null
      }
      // An unfinished chip, or a change back to what is shown, refilters nothing.
      if (
        activeRulesKey(nextQuery) === activeRulesKey(latest.appliedQuery) &&
        nextRange === latest.appliedRange
      ) {
        setIsLoading(false)
        return
      }

      resetPage()
      setBucketSpan(null)
      setRowSelection({})
      const rangeChanged = nextRange !== latest.appliedRange
      const commit = () => {
        pendingRef.current = null
        // A bar clicked during the wait belongs to the old buckets.
        if (rangeChanged) setBucketSpan(null)
        setAppliedQuery(nextQuery)
        setAppliedRange(nextRange)
        setIsLoading(false)
      }
      // Frozen demo guard: ?demo=frozen pins the demo, so no timer starts.
      if (document.documentElement.dataset.demo === "frozen") {
        commit()
        return
      }
      setIsLoading(true)
      pendingRef.current = window.setTimeout(commit, APPLY_DELAY_MS)
    },
    [resetPage]
  )

  const handleRangeChange = useCallback(
    (range: TimeRange) => scheduleApply({ range }),
    [scheduleApply]
  )

  // The block's page header is gone: its title went on 2026-11-14 and its
  // range toggle and Export sit in the app header at every width, outside
  // this tree (header-actions.tsx). They read here what it passed them.
  useEffect(() => {
    publishRangeControls({
      range: timeRange,
      appliedRange,
      onRangeChange: handleRangeChange,
      filtered: gridEvents,
      // 供应商页没有勾选列，导出只走「当前筛选」。
      selected: supplierView ? [] : selectedEvents,
    })
  }, [timeRange, appliedRange, handleRangeChange, gridEvents, selectedEvents, supplierView])
  useEffect(() => () => publishRangeControls(null), [])

  // ── Views ──

  const handleSelectView = useCallback(
    (id: string) => {
      const view = views.find((item) => item.id === id)
      if (!view) return
      setActiveViewId(view.id)
      scheduleApply({ query: view.query })
    },
    [views, scheduleApply]
  )

  function handleSaveView(name: string) {
    customViewSeq.current += 1
    const view: SavedView = {
      id: `view-custom-${customViewSeq.current}`,
      name,
      query,
      builtIn: false,
    }
    const previousId = activeViewId
    setViews((current) => [...current, view])
    setActiveViewId(view.id)
    toast.success(supplierView ? "视图已保存" : "View saved", {
      description: name,
      icon: TOAST_SUCCESS_ICON,
      duration: UNDO_TOAST_MS,
      action: {
        label: supplierView ? "撤销" : "Undo",
        onClick: () => {
          setViews((current) => current.filter((item) => item.id !== view.id))
          // The rules stay applied, so the old view reads as edited again.
          setActiveViewId((current) =>
            current === view.id ? previousId : current
          )
        },
      },
    })
  }

  function handleDeleteView(view: SavedView) {
    const index = views.findIndex((item) => item.id === view.id)
    const previousId = views[index - 1]?.id
    setViews((current) => current.filter((item) => item.id !== view.id))
    setActiveViewId(ALL_EVENTS_VIEW_ID)
    scheduleApply({ query: EMPTY_FILTER_QUERY })
    toast.success(supplierView ? "视图已删除" : "View deleted", {
      description: view.name,
      icon: TOAST_SUCCESS_ICON,
      duration: UNDO_TOAST_MS,
      action: {
        label: supplierView ? "撤销" : "Undo",
        onClick: () => {
          // Re-anchored to its old neighbour, so it lands in place.
          setViews((current) => {
            if (current.some((item) => item.id === view.id)) return current
            const after = current.findIndex((item) => item.id === previousId)
            const at = after >= 0 ? after + 1 : current.length
            return [...current.slice(0, at), view, ...current.slice(at)]
          })
          setActiveViewId(view.id)
          scheduleApply({ query: view.query })
        },
      },
    })
  }

  function handleClearFilters() {
    setActiveViewId(ALL_EVENTS_VIEW_ID)
    scheduleApply({ query: EMPTY_FILTER_QUERY })
  }

  function handleClearAll() {
    setSearch("")
    setBucketSpan(null)
    resetPage()
    handleClearFilters()
  }

  const handleNarrow = useCallback(
    (field: "actor" | "resource", value: string) => {
      scheduleApply({
        query: withRule(latestRef.current.query, {
          field,
          operator: "is",
          value,
        }),
      })
    },
    [scheduleApply]
  )

  // ── Reviews ──

  /** Sets or clears the review on these events; returns the exact undo. */
  const applyReview = useCallback((ids: string[], reviewed: boolean) => {
    const idSet = new Set(ids)
    const priors = new Map<string, ReviewFields>(
      latestRef.current.events
        .filter((event) => idSet.has(event.id))
        .map((event) => [
          event.id,
          { reviewedBy: event.reviewedBy, reviewedAt: event.reviewedAt },
        ])
    )
    setEvents((current) =>
      current.map((event) =>
        idSet.has(event.id) ? withReview(event, reviewed) : event
      )
    )
    return () =>
      setEvents((current) =>
        current.map((event) => {
          const prior = priors.get(event.id)
          return prior ? { ...event, ...prior } : event
        })
      )
  }, [])

  const handleToggleReview = useCallback(
    (event: AuditEvent) => {
      const reviewed = !event.reviewedBy
      const undo = applyReview([event.id], reviewed)
      toast.success(reviewed ? "Entry reviewed" : "Review reopened", {
        description: `${event.action} by ${ACTORS[event.actorId].name}`,
        icon: TOAST_SUCCESS_ICON,
        duration: UNDO_TOAST_MS,
        action: { label: "Undo", onClick: undo },
      })
    },
    [applyReview]
  )

  function handleBulkReview(ids: string[]) {
    const idSet = new Set(ids)
    const targets = events
      .filter((event) => idSet.has(event.id) && !event.reviewedBy)
      .map((event) => event.id)
    if (targets.length === 0) return
    const undo = applyReview(targets, true)
    setRowSelection({})
    toast.success(
      `${targets.length} ${targets.length === 1 ? "entry" : "entries"} reviewed`,
      {
        description: `Marked by ${ACTORS[CURRENT_REVIEWER].name}`,
        icon: TOAST_SUCCESS_ICON,
        duration: UNDO_TOAST_MS,
        action: { label: "Undo", onClick: undo },
      }
    )
  }

  // ── Sheet ──

  const handleOpenEvent = useCallback(
    (id: string) => {
      const open = () =>
        sheet.set({
          activeId: id,
          retainedId: id,
          open: true,
          form: null,
          focusAfterClose: null,
        })
      const target = events.find((event) => event.id === id)
      // 摘要事件没有 certs（首屏瘦身）：打开抽屉前按需取本家明细再打开，避免抽屉先空后跳。
      if (!resolveEventDetail || !target?.supplier || target.supplier.certs !== undefined) {
        open()
        return
      }
      void resolveEventDetail(target)
        .then((detail) => {
          if (!detail) return
          setEvents((current) =>
            current.map((event) =>
              event.id === id && event.supplier
                ? { ...event, supplier: { ...event.supplier, ...detail } }
                : event
            )
          )
        })
        .catch(() => {})
        .finally(open)
    },
    [sheet, resolveEventDetail, events]
  )

  // 供应商明细列：走外部工厂生成，台账页 columnFactory 为空则 Grid 用默认列。
  const columnsOverride = useMemo(
    () => columnFactory?.({ onOpen: handleOpenEvent }),
    [columnFactory, handleOpenEvent]
  )

  // A notification that names an entry opens it here, as its row does
  // (components/app-shell/open-requests.ts).
  useOpenRequest(
    "entry",
    useCallback(
      (id: string) => {
        if (events.some((event) => event.id === id)) handleOpenEvent(id)
      },
      [events, handleOpenEvent]
    )
  )

  function handleSheetOpenChange(open: boolean) {
    sheet.set(open ? { open } : { open, activeId: null })
  }

  // ── Entries: add, edit ──

  const handleNewEntry = useCallback(
    () =>
      sheet.set({
        activeId: null,
        open: true,
        form: { mode: "create" },
        focusAfterClose: NEW_ENTRY,
      }),
    [sheet]
  )

  /** From the view's Edit entry or a row's menu: the sheet as the form,
   *  open on that entry. */
  const handleEditEntry = useCallback(
    (id: string) =>
      sheet.set({
        activeId: id,
        retainedId: id,
        open: true,
        form: { mode: "edit", id },
        focusAfterClose: null,
      }),
    [sheet]
  )

  /** An edit goes back to its view; a new entry's form closes the sheet. */
  function handleCancelEntry() {
    if (sheet.get().form?.mode === "edit") sheet.set({ form: null })
    else sheet.set({ open: false, activeId: null })
  }

  function handleSaveEntry(draft: EntryDraft) {
    const form = sheet.get().form
    if (form?.mode === "edit") {
      const prior = latestRef.current.events.find(
        (event) => event.id === form.id
      )
      if (!prior?.journal) return
      const next = editEntry(prior, draft)
      setEvents((current) =>
        current.map((event) => (event.id === prior.id ? next : event))
      )
      sheet.set({ form: null })
      toast.success(
        next.outcome === "success"
          ? "Entry updated"
          : "Entry updated, held for sign-off",
        {
          description: entryLine(next),
          icon: TOAST_SUCCESS_ICON,
          duration: UNDO_TOAST_MS,
          action: {
            label: "Undo",
            onClick: () =>
              setEvents((current) =>
                current.map((event) => (event.id === prior.id ? prior : event))
              ),
          },
        }
      )
      return
    }

    entrySeq.current += 1
    const created = entryFromDraft(draft, entrySeq.current)
    setNextEntryNumber(entrySeq.current + 1)
    setEvents((current) => [created, ...current])
    // As a line added on the P&L: nothing filters the new row out of view.
    handleClearAll()
    sheet.set({ open: false, activeId: null, focusAfterClose: created.id })
    toast.success(
      created.outcome === "success"
        ? "Entry posted"
        : "Entry held for sign-off",
      {
        description: entryLine(created),
        icon: TOAST_SUCCESS_ICON,
        duration: UNDO_TOAST_MS,
        action: {
          label: "Undo",
          onClick: () =>
            setEvents((current) =>
              current.filter((event) => event.id !== created.id)
            ),
        },
      }
    )
  }

  function handleReviewAll() {
    // No search or bar narrows it, so the grid count equals the queue's.
    setSearch("")
    setBucketSpan(null)
    setRowSelection({})
    resetPage()
    handleSelectView(OPEN_DENIALS_VIEW_ID)
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    gridRef.current?.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "start",
    })
  }

  return (
    <TooltipProvider delay={200}>
      {/* Inside the shell the inset is the page: it pads it and sets its
          height, so the block's screen-tall wrapper and its page padding go.
          The block's centred 1320px column went too (2026-11-14, the
          developer's request), so the log fills the inset at any width, as
          Margin's other pages do. */}
      <div className="flex w-full flex-col bg-background">
        <div className="w-full">
          <div className="@container flex w-full flex-col gap-4">
            {/* Three fifths to two: the queue's two-line rows need more than a
                third to stay readable. */}
            {summaryStrip ? (
              <div className="min-w-0">{summaryStrip}</div>
            ) : null}
            <div
              className={
                // 两块业务模块各自自然高度（模块 1 环图比模块 2 高，强行等高一侧会留大片空白）；
                // 审计日志原布局仍等高拉伸。有摘要条带时列表独占一行。
                summaryStrip
                  ? "grid grid-cols-1 gap-4"
                  : signalModules
                    ? "grid grid-cols-1 items-start gap-4 @4xl:grid-cols-5"
                    : "grid grid-cols-1 items-stretch gap-4 @4xl:grid-cols-5"
              }
            >
              {summaryStrip ? null : signalModules ? (
                <>
                  <div className="min-w-0 @4xl:col-span-3">{signalModules.left}</div>
                  <div className="min-w-0 @4xl:col-span-2">{signalModules.right}</div>
                </>
              ) : (
              <SignalRow
                events={queryEvents}
                priorTotal={priorTotal}
                range={appliedRange}
                selection={bucketSpan}
                onSelectionChange={(span) => {
                  setBucketSpan(span)
                  setRowSelection({})
                  resetPage()
                }}
                denied={deniedQueue}
                inScope={deniedInScope}
                sheet={sheet}
                onOpenEvent={handleOpenEvent}
                onReview={handleToggleReview}
                onReviewAll={handleReviewAll}
                outcomeLabels={outcomeLabels}
              />
              )}
              <section
                ref={gridRef}
                aria-label={supplierView ? "供应商列表" : "记录"}
                className={
                  summaryStrip
                    ? "min-w-0 scroll-mt-4"
                    : "min-w-0 scroll-mt-4 @4xl:col-span-5"
                }
              >
                <AuditGridView
                  columnsOverride={columnsOverride}
                  gridEvents={gridEvents}
                  allEvents={events}
                  selectedEvents={selectedEvents}
                  isLoading={isLoading}
                  appliedRange={appliedRange}
                  pagination={pagination}
                  setPagination={setPagination}
                  rowSelection={rowSelection}
                  setRowSelection={setRowSelection}
                  views={views}
                  activeView={activeView}
                  viewEdited={viewEdited}
                  viewCounts={viewCounts}
                  onSelectView={handleSelectView}
                  onSaveView={handleSaveView}
                  onResetView={() => scheduleApply({ query: activeView.query })}
                  onDeleteView={handleDeleteView}
                  query={query}
                  onQueryChange={(next) => scheduleApply({ query: next })}
                  search={search}
                  onSearchChange={(next) => {
                    setSearch(next)
                    setRowSelection({})
                    resetPage()
                  }}
                  onClearFilters={handleClearFilters}
                  onClearAll={handleClearAll}
                  onWidenRange={() => scheduleApply({ range: "30d" })}
                  onNarrow={handleNarrow}
                  onToggleReview={handleToggleReview}
                  onBulkReview={handleBulkReview}
                  matchesGrid={matchesGrid}
                  sheet={sheet}
                  onOpenEvent={handleOpenEvent}
                  onSheetOpenChange={handleSheetOpenChange}
                  nextEntryNumber={nextEntryNumber}
                  showNewEntry={showNewEntry}
                  supplierView={supplierView}
                  canEditSupplier={canEditSupplier}
                  onSupplierSaved={handleSupplierSaved}
                  SheetComponent={SheetComponent}
                  onNewEntry={handleNewEntry}
                  onEditEntry={handleEditEntry}
                  onSaveEntry={handleSaveEntry}
                  onCancelEntry={handleCancelEntry}
                />
              </section>
            </div>
          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}
