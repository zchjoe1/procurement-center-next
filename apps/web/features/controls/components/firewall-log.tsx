"use no memo"

import { useCallback, useMemo, useRef, useState } from "react"
import { Badge } from "@/components/reui/badge"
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
import { useTable, type PaginationState } from "@tanstack/react-table"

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
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Detached, useDetachedState } from "@/hooks/use-detached-state"

import {
  type LoggedVerdict,
  type PayeeEntry,
  payeeName,
  type Rule,
  VERDICT_CONFIG,
  VERDICT_ORDER,
} from "./data"
import type { FirewallActions } from "./firewall"
import { ruleIdsOf, type LogEntry } from "./firewall-engine"
import { LIST_ICONS, UI_ICONS } from "./icons"
import {
  LogCardContext,
  logOpenId,
  LogSheetContext,
  type LogCardState,
  type LogSheetState,
} from "./log-cells"
import { createLogColumns } from "./log-columns"
import { RequestSheet, type SheetTab } from "./request-sheet"
import { HEADER_ROW } from "./sheet-parts"

export type LogTab = "all" | LoggedVerdict

/** What narrows the log; lifted so a rule or a list entry can set it. */
export type LogView = {
  verdict: LogTab
  search: string
  ruleId: string | null
  /** A trusted or blocked payee's entry: the actions it decided. */
  entryId: string | null
}

export const EMPTY_LOG_VIEW: LogView = {
  verdict: "all",
  search: "",
  ruleId: null,
  entryId: null,
}

const decidedBy = (entry: LogEntry, entryId: string) =>
  entry.matched?.kind === "list" && entry.matched.id === entryId

const TABS: { value: LogTab; label: string }[] = [
  { value: "all", label: "All" },
  ...VERDICT_ORDER.map((verdict) => ({
    value: verdict,
    label: VERDICT_CONFIG[verdict].label,
  })),
]

function matchesSearch(entry: LogEntry, search: string) {
  const query = search.trim().toLowerCase()
  if (!query) return true
  return [
    entry.ip,
    entry.path,
    entry.id,
    entry.matched?.label ?? "",
    entry.country,
    entry.payee ?? "",
    entry.payee ? payeeName(entry.payee) : "",
  ].some((value) => value.toLowerCase().includes(query))
}

// The pager's page buttons sit at the footer's right edge, placed by their
// own width. A slow device paints before the last of them has arrived, and
// the first then stepped left as the rest landed (200px at 20x CPU, on
// Transactions). The footer shows once its last node, the marker that ends
// it, is in the document, as the app header's actions do.
const PAGER_AWAIT_WHOLE = "[&:not(:has(>[data-pager-end]))]:invisible"
/** The marker PAGER_AWAIT_WHOLE waits for. Not rendered, so it takes no gap. */
const PAGER_END = <span data-pager-end hidden />

export function FirewallLog({
  log,
  rules,
  entries,
  following,
  onFollowingChange,
  view,
  onViewChange,
  actions,
}: {
  log: LogEntry[]
  rules: Rule[]
  entries: PayeeEntry[]
  following: boolean
  onFollowingChange: (following: boolean) => void
  view: LogView
  onViewChange: (view: LogView) => void
  actions: FirewallActions
}) {
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  })
  // The sheet and the one open hover card. Written from handlers and read
  // by the sheet and by the cells they change, never by this component, so
  // neither renders the grid (log-cells.tsx). The tab is kept across opens
  // and J/K; a cell names the tab its card previews.
  const sheet = useDetachedState<LogSheetState>({
    id: null,
    open: false,
    tab: "details",
    opener: null,
  })
  const cards = useDetachedState<LogCardState>({ openKey: null })
  const searchRef = useRef<HTMLInputElement>(null)

  // A view change resets the page in the same render.
  const [seenView, setSeenView] = useState(view)
  if (seenView !== view) {
    setSeenView(view)
    if (pagination.pageIndex !== 0) {
      setPagination((current) => ({ ...current, pageIndex: 0 }))
    }
  }

  const filterRule = view.ruleId
    ? (rules.find((rule) => rule.id === view.ruleId) ?? null)
    : null
  const filterEntry = view.entryId
    ? (entries.find((entry) => entry.id === view.entryId) ?? null)
    : null
  const preTab = useMemo(
    () =>
      log.filter(
        (entry) =>
          matchesSearch(entry, view.search) &&
          (!view.ruleId || ruleIdsOf(entry).includes(view.ruleId)) &&
          (!view.entryId || decidedBy(entry, view.entryId))
      ),
    [log, view.search, view.ruleId, view.entryId]
  )
  const counts = useMemo(() => {
    const tally: Record<LogTab, number> = {
      all: preTab.length,
      blocked: 0,
      challenged: 0,
      allowed: 0,
      logged: 0,
    }
    for (const entry of preTab) tally[entry.verdict] += 1
    return tally
  }, [preTab])
  const visible = useMemo(
    () =>
      view.verdict === "all"
        ? preTab
        : preTab.filter((entry) => entry.verdict === view.verdict),
    [preTab, view.verdict]
  )

  // The cell that opened the sheet gets focus back, unless J/K moved on. In
  // the sheet's state, where the block kept a ref: the columns take `open`
  // during render, and a callback that writes a ref may not be handed over
  // there.
  const open = useCallback(
    (id: string, tab?: SheetTab, element?: HTMLElement) => {
      sheet.set({
        opener: element ? { id, element } : null,
        id,
        open: true,
        ...(tab ? { tab } : {}),
      })
    },
    [sheet]
  )
  const returnTarget = () => {
    const { id, opener } = sheet.get()
    if (!id) return null
    if (opener?.id === id && opener.element.isConnected) {
      return opener.element
    }
    return document.getElementById(logOpenId(id))
  }
  const columns = useMemo(() => createLogColumns(open), [open])

  const table = useTable({
    features: dataGridFeatures,
    data: visible,
    columns,
    getRowId: (row) => row.id,
    state: { pagination },
    onPaginationChange: setPagination,
    // Live events land on top without bouncing the reader to page one.
    autoResetPageIndex: false,
  })

  const orderedIds = visible.map((entry) => entry.id)
  /** Where the sheet's action stands in the rows; -1 once it has left. */
  const indexOf = (id: string | null) =>
    log.some((entry) => entry.id === id) ? orderedIds.indexOf(id ?? "") : -1
  const narrowed =
    view.verdict !== "all" ||
    view.search.length > 0 ||
    view.ruleId !== null ||
    view.entryId !== null

  function stepTo(direction: 1 | -1) {
    const index = indexOf(sheet.get().id) + direction
    const id = orderedIds[index]
    if (!id) return
    const page = Math.floor(index / pagination.pageSize)
    if (page !== pagination.pageIndex) {
      setPagination((current) => ({ ...current, pageIndex: page }))
    }
    sheet.set({ id })
  }

  const set = (patch: Partial<LogView>) => onViewChange({ ...view, ...patch })

  return (
    <LogSheetContext.Provider value={sheet}>
      <LogCardContext.Provider value={cards}>
        <DataGrid
          table={table}
          recordCount={visible.length}
          onRowClick={(entry) => open(entry.id)}
          emptyMessage={
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  {narrowed ? UI_ICONS.searchX : UI_ICONS.shield}
                </EmptyMedia>
                <EmptyTitle>
                  {narrowed ? "No Matching Events" : "No Events Yet"}
                </EmptyTitle>
                <EmptyDescription>
                  {narrowed
                    ? "No sampled action fits this view."
                    : "Nothing has met a rule or safeguard."}
                </EmptyDescription>
              </EmptyHeader>
              {narrowed ? (
                <EmptyContent>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onViewChange(EMPTY_LOG_VIEW)}
                  >
                    Clear Filters
                  </Button>
                </EmptyContent>
              ) : null}
            </Empty>
          }
          tableLayout={{ dense: true }}
          tableClassNames={{
            edgeCell:
              "first:ps-(--frame-panel-header-px) last:pe-(--frame-panel-header-px)",
            headerRow: HEADER_ROW,
            bodyRow: "[&:has([aria-current=true])]:bg-muted/50",
          }}
        >
          <Frame dense spacing="default" className="h-full w-full">
            <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-px">
                <FrameTitle>Decision Log</FrameTitle>
                <FrameDescription className="text-xs tabular-nums">
                  {`${visible.length} ${visible.length === 1 ? "action" : "actions"} the controls acted on, newest first`}
                </FrameDescription>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  aria-pressed={following}
                  onClick={() => onFollowingChange(!following)}
                >
                  {following ? (
                    <span aria-hidden="true" className="relative flex size-2">
                      <span className="absolute inset-0 animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" />
                      <span className="relative size-2 rounded-full bg-success" />
                    </span>
                  ) : (
                    UI_ICONS.play
                  )}
                  Live
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={visible.length === 0}
                  aria-label="Export log"
                  onClick={() => actions.exportLog(orderedIds)}
                >
                  {UI_ICONS.csv}
                  <span className="max-sm:sr-only">Export</span>
                </Button>
              </div>
            </FrameHeader>

            <FramePanel className="flex flex-col p-0">
              <Tabs
                value={view.verdict}
                onValueChange={(value) => {
                  const next = TABS.find((tab) => tab.value === value)
                  if (next) set({ verdict: next.value })
                }}
              >
                <TabsList
                  variant="line"
                  className="no-scrollbar h-10! w-full scroll-fade-x justify-start gap-5 overflow-x-auto border-b bg-transparent px-(--frame-panel-header-px) py-0!"
                >
                  {TABS.map((tab) => (
                    <TabsTrigger
                      key={tab.value}
                      value={tab.value}
                      className="h-full! flex-none gap-1.5 px-1 after:-bottom-px!"
                    >
                      {tab.label}
                      <Badge
                        variant="outline"
                        radius="full"
                        className="tabular-nums"
                      >
                        {counts[tab.value]}
                      </Badge>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              <div className="flex flex-wrap items-center gap-2 px-(--frame-panel-header-px) py-(--frame-panel-header-py)">
                <InputGroup className="min-w-48 flex-1 sm:max-w-64">
                  <InputGroupAddon align="inline-start">
                    {UI_ICONS.search}
                  </InputGroupAddon>
                  <InputGroupInput
                    ref={searchRef}
                    placeholder="Search IP, action or payee..."
                    aria-label="Search the log"
                    value={view.search}
                    onChange={(event) => set({ search: event.target.value })}
                  />
                  {view.search.length > 0 ? (
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        aria-label="Clear search"
                        size="icon-xs"
                        onClick={() => {
                          set({ search: "" })
                          searchRef.current?.focus()
                        }}
                      >
                        {UI_ICONS.close}
                      </InputGroupButton>
                    </InputGroupAddon>
                  ) : null}
                </InputGroup>

                {filterRule || view.ruleId ? (
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={`Stop filtering by ${filterRule?.name ?? view.ruleId}`}
                    onClick={() => set({ ruleId: null })}
                  >
                    {UI_ICONS.rules}
                    <span className="max-w-40 truncate">
                      {filterRule?.name ?? view.ruleId}
                    </span>
                    {UI_ICONS.close}
                  </Button>
                ) : null}

                {filterEntry || view.entryId ? (
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={`Stop filtering by ${filterEntry ? payeeName(filterEntry.payee) : view.entryId}`}
                    onClick={() => set({ entryId: null })}
                  >
                    {filterEntry
                      ? LIST_ICONS[filterEntry.list]
                      : UI_ICONS.rules}
                    <span className="max-w-40 truncate">
                      {filterEntry
                        ? payeeName(filterEntry.payee)
                        : view.entryId}
                    </span>
                    {UI_ICONS.close}
                  </Button>
                ) : null}

                {narrowed ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="ms-auto"
                    onClick={() => onViewChange(EMPTY_LOG_VIEW)}
                  >
                    {UI_ICONS.filterClear}
                    Clear
                  </Button>
                ) : null}
              </div>

              <Separator />

              {/* A narrowed log keeps the row's height, its footer on the floor. */}
              <div className="min-h-0 flex-1">
                <DataGridScrollArea>
                  <DataGridTable />
                </DataGridScrollArea>
              </div>

              {visible.length > 0 ? (
                <>
                  <Separator />
                  <FrameFooter className={PAGER_AWAIT_WHOLE}>
                    {/* Three page buttons keep the bar on one line beside the
                      lists, so a narrowed log keeps the footer's height. */}
                    <DataGridPagination
                      sizes={[10, 25, 50]}
                      moreLimit={3}
                      info="{from} - {to} of {count} events"
                    />
                    {PAGER_END}
                  </FrameFooter>
                </>
              ) : null}
            </FramePanel>
          </Frame>
        </DataGrid>

        <Detached state={sheet}>
          {({ id, open: sheetOpen, tab }) => {
            const sheetEntry = log.find((entry) => entry.id === id) ?? null
            return (
              <RequestSheet
                entry={sheetEntry}
                open={sheetOpen && sheetEntry !== null}
                onOpenChange={(next) => sheet.set({ open: next })}
                index={indexOf(id)}
                total={orderedIds.length}
                onStep={stepTo}
                tab={tab}
                onTabChange={(next) => sheet.set({ tab: next })}
                returnTarget={returnTarget}
                entries={entries}
                actions={actions}
              />
            )
          }}
        </Detached>
      </LogCardContext.Provider>
    </LogSheetContext.Provider>
  )
}
