"use client"

// ReUI data-grid-advanced-28 (Invoice Manager), relocated to
// features/receivables/. The block's page.tsx carried the directive; the
// route is a server component, so it moves to the entry the route renders.

import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import { DataGrid as ReuiDataGrid } from "@/components/reui/data-grid/data-grid"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Detached } from "@/hooks/use-detached-state"
import { cn } from "cn"

import { OWNERS } from "./data"
import { ConfirmDialog } from "./confirm-dialog"
import { GridToolbar } from "./grid-toolbar"
import { ICON_ON_PHONE, UI_ICONS } from "./icons"
import { GridFactsProvider, InvoiceActionsProvider } from "./invoice-cells"
import { type GridRow } from "./invoice-groups"
import { balanceUsdOf } from "./invoice-math"
import { InvoiceSheet } from "./invoice-sheet"
import {
  ACTIONS_AWAIT_WHOLE,
  FIT,
  GRID_I18N,
  HIDEABLE_COLUMNS,
  PAGER_AWAIT_WHOLE,
  PAGER_END,
  PREFILL,
  SCROLL_AREA,
  PAGE_SIZES,
} from "./invoice-manager-shared"
import { useManagerCore } from "./invoice-manager-core"
import { useManagerDialogs } from "./invoice-manager-dialogs"
import { useManagerRowActions } from "./invoice-manager-row-actions"
import { useManagerSelection } from "./invoice-manager-selection"
import { useManagerSheetActions } from "./invoice-manager-sheet-actions"
import { SelectionBar } from "./selection-bar"
import { SummaryCards } from "./summary-cards"
import { ZoomContext } from "./timeline"
import { CAP_BOX, StateMessage } from "./value-faces"

export function InvoiceManager() {
  const core = useManagerCore()
  const dialogs = useManagerDialogs(core)
  const rowCommands = useManagerRowActions(core, dialogs)
  const sheetCommands = useManagerSheetActions(core, dialogs, rowCommands)
  const picked = useManagerSelection(core)

  const {
    store,
    demo,
    mounted,
    panelRef,
    onFadeScroll,
    failed,
    setRetried,
    status,
    counts,
    changeStatus,
    searchRef,
    searchQuery,
    handleSearchChange,
    owners,
    changeOwners,
    groupBy,
    changeGroupBy,
    zoom,
    setZoom,
    columnVisibility,
    setColumnVisibility,
    table,
    ordered,
    facts,
    invoices,
    narrowed,
    totals,
    overlays,
    originRef,
    steppingAsideRef,
    clearFilters,
  } = core
  const { openSheet, comeBack } = dialogs
  const { rowActions } = rowCommands
  const { sheetActions } = sheetCommands
  const {
    hasSelection,
    selected,
    remindable,
    allPaused,
    remindSelected,
    assignSelected,
    togglePauseSelected,
    exportSelected,
    exportShown,
    afterBulk,
  } = picked

  // ── States ──

  // Names only what is narrowing the list, as the user typed it.
  const searched = searchQuery.trim()
  const ownerNames = owners
    .map((id) => OWNERS[id].name.split(" ")[0])
    .join(" and ")
  const noMatchText =
    searched && ownerNames
      ? `Nothing matches "${searched}" in ${ownerNames}'s invoices.`
      : searched
        ? `Nothing matches "${searched}".`
        : `${ownerNames} has no invoices here.`

  const emptyMessage = failed ? (
    <StateMessage
      icon={UI_ICONS.warning}
      title="Invoices Didn't Load"
      description="The ledger failed to load. Nothing was changed."
      action={
        <Button
          type="button"
          variant="outline"
          className="text-foreground"
          onClick={() => setRetried(true)}
        >
          {UI_ICONS.retry}
          Retry
        </Button>
      }
    />
  ) : invoices.length === 0 ? (
    <StateMessage
      icon={UI_ICONS.inbox}
      title="No Invoices Yet"
      description="Invoices land here once they are drafted or sent."
    />
  ) : narrowed.length === 0 ? (
    <StateMessage
      icon={UI_ICONS.searchEmpty}
      title="No Matching Invoices"
      description={noMatchText}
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
  ) : (
    <StateMessage
      icon={UI_ICONS.check}
      title="Nothing Here"
      description="No invoices have this status right now."
      action={
        <Button
          type="button"
          variant="outline"
          className="text-foreground"
          onClick={() => changeStatus("all")}
        >
          Show All
        </Button>
      }
    />
  )

  // Group headers: a band in the lane's hue (a quiet one for customers and
  // owners) whose note runs on over the empty cells, so the column lines stop
  // there.
  const groupRow = cn(
    "[&:has([data-group-row])>td]:overflow-visible [&:has([data-group-row])>td]:border-e-transparent [&:has([data-group-row])>td]:py-2",
    "[&:has([data-group-row]:not([data-lane]))>td]:bg-muted/50",
    "[&:has([data-lane=closed])>td]:bg-success/6 [&:has([data-lane=drafts])>td]:bg-muted/50 [&:has([data-lane=needs])>td]:bg-warning/8 [&:has([data-lane=waiting])>td]:bg-info/8"
  )

  const columnChoices = HIDEABLE_COLUMNS.map((column) => ({
    ...column,
    visible: columnVisibility[column.id] !== false,
  }))

  return (
    <TooltipProvider>
      <ZoomContext.Provider value={zoom}>
        <InvoiceActionsProvider value={rowActions}>
          <GridFactsProvider value={facts}>
            <ReuiDataGrid
              table={table}
              recordCount={ordered.length}
              emptyMessage={emptyMessage}
              i18n={GRID_I18N}
              getRowStatus={(row: GridRow) =>
                row.kind === "invoice" ? store.marks[row.id] : undefined
              }
              isLoading={demo === "loading"}
              loadingMode="skeleton"
              tableLayout={{
                // Dense 8px sides let every column fit the home preview
                // without a sideways scroll.
                dense: true,
                cellBorder: true,
                // On so Timeline's meta.autoSize can take the free width.
                columnsResizable: true,
                columnsPinnable: false,
                headerSticky: true,
              }}
              tableClassNames={{
                bodyRow: groupRow,
                edgeCell:
                  "first:ps-(--frame-panel-header-px) last:pe-(--frame-panel-header-px)",
              }}
            >
              <Frame
                dense
                variant="default"
                spacing="default"
                className={cn("w-full", FIT.frame)}
              >
                <FrameHeader className="flex-row items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 flex-col gap-px">
                    <FrameTitle>Invoices</FrameTitle>
                    <FrameDescription className="text-xs text-balance">
                      What customers owe, when they&apos;ll pay and what to do
                      next
                    </FrameDescription>
                  </div>
                  {/* New Invoice is Margin's: the block made invoices only by
                      duplicating one. It opens the block's form, blank. */}
                  <div
                    className={cn(
                      "flex shrink-0 items-center gap-2",
                      ACTIONS_AWAIT_WHOLE
                    )}
                  >
                    <Button
                      type="button"
                      variant="outline"
                      className={cn(ICON_ON_PHONE, "shrink-0")}
                      aria-label="Export"
                      disabled={ordered.length === 0}
                      onClick={exportShown}
                    >
                      {UI_ICONS.export}
                      <span className={cn(CAP_BOX, "max-sm:sr-only")}>
                        Export
                      </span>
                    </Button>
                    <Button
                      type="button"
                      className={cn(ICON_ON_PHONE, "shrink-0")}
                      aria-label="New Invoice"
                      onClick={(event) =>
                        openSheet({ mode: "create" }, event.currentTarget)
                      }
                    >
                      {UI_ICONS.plus}
                      <span className={cn(CAP_BOX, "max-sm:sr-only")}>
                        New Invoice
                      </span>
                    </Button>
                    <span data-actions-end hidden />
                  </div>
                </FrameHeader>

                <SummaryCards
                  figures={totals}
                  loading={demo === "loading" || failed}
                />

                <FramePanel
                  ref={panelRef}
                  data-prefill={mounted ? undefined : ""}
                  onScrollCapture={onFadeScroll}
                  className={cn("p-0", PREFILL, FIT.panel)}
                >
                  <GridToolbar
                    status={status}
                    counts={counts}
                    onStatusChange={changeStatus}
                    searchRef={searchRef}
                    searchQuery={searchQuery}
                    onSearchChange={handleSearchChange}
                    owners={owners}
                    onOwnersChange={changeOwners}
                    groupBy={groupBy}
                    onGroupByChange={changeGroupBy}
                    zoom={zoom}
                    onZoomChange={setZoom}
                    columns={columnChoices}
                    onColumnChange={(id, visible) =>
                      setColumnVisibility((current) => ({
                        ...current,
                        [id]: visible,
                      }))
                    }
                  />
                  <Separator />
                  <DataGridScrollArea
                    orientation="horizontal"
                    className={SCROLL_AREA}
                  >
                    <DataGridTable />
                  </DataGridScrollArea>
                  <Separator />
                  <FrameFooter className={PAGER_AWAIT_WHOLE}>
                    <DataGridPagination sizes={PAGE_SIZES} />
                    {PAGER_END}
                  </FrameFooter>
                </FramePanel>
              </Frame>
            </ReuiDataGrid>

            {hasSelection ? (
              <SelectionBar
                count={selected.length}
                openUsd={selected.reduce(
                  (sum, invoice) => sum + balanceUsdOf(invoice),
                  0
                )}
                remindable={remindable.length}
                allPaused={allPaused}
                onRemind={remindSelected}
                onAssign={assignSelected}
                onTogglePause={togglePauseSelected}
                onExport={exportSelected}
                onClear={afterBulk}
              />
            ) : null}

            <Detached state={overlays}>
              {({ sheetState, sheetOpen, pendingConfirm, confirmOpen }) => (
                <>
                  <InvoiceSheet
                    state={sheetState}
                    open={sheetOpen}
                    onOpenChange={(open) => overlays.set({ sheetOpen: open })}
                    finalFocus={() => {
                      if (steppingAsideRef.current) {
                        steppingAsideRef.current = false
                        return false
                      }
                      const origin = originRef.current
                      return origin?.isConnected ? origin : true
                    }}
                    invoices={store.invoices}
                    byId={store.byId}
                    actions={sheetActions}
                  />

                  <ConfirmDialog
                    open={confirmOpen}
                    onOpenChange={(open) => {
                      overlays.set({ confirmOpen: open })
                      if (!open) comeBack()
                    }}
                    pending={pendingConfirm}
                  />
                </>
              )}
            </Detached>
          </GridFactsProvider>
        </InvoiceActionsProvider>
      </ZoomContext.Provider>
    </TooltipProvider>
  )

}
