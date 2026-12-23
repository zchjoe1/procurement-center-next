"use client"

// Project budget: the health tiles, the toolbar, the grid of lines under
// their workstreams or vendors, the line sheet and the delete dialog. Owns
// the view state; budget-store owns the lines, the reserve and the change log.
import {
  DataGrid as ReuiDataGrid,
} from "@/components/reui/data-grid/data-grid"
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameFooter,
  FramePanel,
} from "@/components/reui/frame"
import { cn } from "cn"

import { useIsMobile } from "@/hooks/use-mobile"

import { Separator } from "@/components/ui/separator"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Detached } from "@/hooks/use-detached-state"

import { BudgetActionsProvider } from "./budget-context"
import { downloadLinesCsv } from "./budget-export"
import { forecastOf } from "./budget-math"
import { type GridRow } from "./budget-rows"
import { HEADER_ROW } from "./value-faces"
import { DeleteDialog } from "./delete-dialog"
import { plural } from "./format"
import { GridToolbar } from "./grid-toolbar"
import { KpiTiles, KpiTilesSkeleton } from "./kpi-tiles"
import { safetyTileFromSummary } from "./kpi-real"
import { INVENTORY_TILES_STUB } from "./kpi-stub"
import { INVENTORY_CATEGORIES } from "./inventory-lines-stub"
import { LineSheet } from "./line-sheet"
import { MobileInventoryCards } from "./mobile-inventory-cards"
import { SCROLL_FADE } from "./scroll-fade"
import { SelectionBar } from "./selection-bar"
import { InventoryTotalRow, TotalRow } from "./totals-rows"
import type { InventoryRowsPayload } from "./inventory-data"
import { notify } from "./project-budget-io"
import {
  FIT,
  PINNED_SURFACE,
  PREFILL,
  SCROLL_AREA,
  SINGLE_START_SEAM,
  NO_EMPTY_DETAIL,
} from "./project-budget-constants"
import { ProjectBudgetEmpty, ProjectBudgetLoadState } from "./project-budget-empty"
import { ProjectBudgetHeader } from "./project-budget-header"
import { useProjectBudgetFlows } from "./project-budget-flows"
import { useProjectBudgetState } from "./project-budget-state"
import { useProjectBudgetTable } from "./project-budget-table"

export type ProjectBudgetProps = {
  /** 卡片标题；默认 block 原值「Project Budget」。 */
  title?: string
  /** 标题下的副标题；默认 block 原值（项目名）。 */
  description?: string
  /** 库存页用库存假数据；默认走原财务 demo，测试与 CRUD 不受影响。 */
  inventory?: boolean
  /** 原材料库存页：批量字段显示「经济批量」；产品页显示「最小生产量」。 */
  material?: boolean
  /** 页面 SSR 预取的真数据；不传时组件自己 fetch（测试/降级路径）。 */
  initialData?: InventoryRowsPayload
  /** 全局搜索跳转带入的初始搜索词（?q=）。 */
  initialSearch?: string
  /** 仅供单测/演示注入种子行；正式页永不传，取数失败不再拿假数据兜底。 */
  demoInventory?: boolean
}

export function ProjectBudget({
  title,
  description,
  inventory = false,
  material = false,
  initialData,
  initialSearch,
  demoInventory = false,
}: ProjectBudgetProps = {}) {
  // 窄屏库存页换成一物料一卡的视图；桌面 DataGrid 保持原样。
  const isMobile = useIsMobile()
  const state = useProjectBudgetState({
    inventory,
    material,
    initialData,
    initialSearch,
    demoInventory,
  })
  const budgetTable = useProjectBudgetTable({ state, inventory, material })
  const budgetFlows = useProjectBudgetFlows({ state, table: budgetTable, inventory })
  const {
    demo,
    failed,
    setRetried,
    invData,
    invError,
    thirdIsSafety,
    invTiles,
    syncing,
    syncInventory,
    overlays,
    addLineRef,
    originRef,
    steppingAsideRef,
    store,
    reloadInventory,
    searchQuery,
    setSearchQuery,
    view,
    setView,
    groupBy,
    setGroupBy,
    density,
    setDensity,
    invCategory,
    setInvCategory,
    searchRef,
    fadeRef,
    onFadeScroll,
  } = state
  const {
    lines,
    shownLines,
    rows,
    totals,
    narrowed,
    table,
    selected,
    hasSelection,
    afterBulk,
    showOverview,
    mounted,
    prefillStyle,
  } = budgetTable
  const {
    budgetActions,
    sheetActions,
    removeLines,
    addLine,
    clearFilters,
    comeBack,
  } = budgetFlows

  // No results comes from the query; empty and error from the data itself.
  const emptyMessage = (
    <ProjectBudgetEmpty
      failed={failed}
      isEmpty={lines.length === 0}
      onRetry={() => setRetried(true)}
      onReload={() => reloadInventory()}
      onClearFilters={clearFilters}
    />
  )

  // 取数失败或还没回来时，不再展示演示行；给可读占位和显式重试。
  if (inventory && !demoInventory && !invData) {
    return (
      <ProjectBudgetLoadState
        error={invError}
        onReload={() => reloadInventory()}
      />
    )
  }

  return (
    <TooltipProvider>
      <BudgetActionsProvider value={budgetActions}>
        <ReuiDataGrid
          table={table}
          recordCount={inventory && invData ? invData.total : shownLines.length}
          emptyMessage={emptyMessage}
          i18n={
            inventory
              ? {
                  labels: {
                    // 排序/列菜单与分页文案统一中文（与标准知识库同款用词）。
                    sortAscending: "升序",
                    sortDescending: "降序",
                    pinColumnStart: "固定到左侧",
                    pinColumnEnd: "固定到右侧",
                    moveColumnStart: "移到左侧",
                    moveColumnEnd: "移到右侧",
                    columnsMenu: "列",
                    unpinColumn: (title) => `取消固定「${title}」列`,
                    toggleColumns: "显示/隐藏列",
                    loading: "加载中",
                    rowsPerPage: "每页行数",
                    paginationInfo: ({ from, to, count }) =>
                      `${from} - ${to} / 共 ${count}`,
                    previousPage: "上一页",
                    nextPage: "下一页",
                    goToPage: (page) => `第 ${page} 页`,
                  },
                }
              : undefined
          }
          getRowStatus={(row: GridRow) =>
            row.kind === "line" ? store.marks[row.id] : undefined
          }
          isLoading={demo === "loading"}
          loadingMode="skeleton"
          tableLayout={{
            dense: density === "compact",
            cellBorder: true,
            // On so Schedule, the one autoSize column, takes the free width.
            columnsResizable: true,
            columnsPinnable: true,
            headerSticky: true,
          }}
          tableClassNames={{
            base: cn(PINNED_SURFACE, SINGLE_START_SEAM, NO_EMPTY_DETAIL),
            // The end column is the row menu, which sets its own insets.
            edgeCell: "first:ps-(--frame-panel-header-px)",
            headerRow: HEADER_ROW,
            // The stock 90% header let the scrolled rows show through it.
            headerSticky: "sticky top-0 z-40 bg-(--data-grid-surface)",
            footer: "sticky bottom-0 z-30",
          }}
        >
          {/* The health tiles lay out by this frame's width, not the window's. */}
          <Frame
            dense
            variant="default"
            spacing="default"
            className={cn("@container/budget w-full", FIT.frame)}
          >
            <ProjectBudgetHeader
              title={title}
              description={description}
              inventory={inventory}
              updatedAt={invData?.updatedAt}
              syncing={syncing}
              addLineRef={addLineRef}
              onSync={() => void syncInventory()}
              onAddLine={addLine}
            />

            {demo === "loading" ? (
              <KpiTilesSkeleton />
            ) : showOverview ? (
              <KpiTiles
                thirdLabel={thirdIsSafety ? "安全库存" : undefined}
                tiles={
                  thirdIsSafety
                    ? {
                        ...(invTiles ?? INVENTORY_TILES_STUB),
                        incoming: safetyTileFromSummary(invData?.summary),
                      }
                    : invTiles
                }
              />
            ) : null}

            <FramePanel className={cn("p-0", FIT.panel)}>
              {/* The bar takes the toolbar's slot at the same height, so
                the rows never shift under the pointer. */}
              {hasSelection ? (
                <SelectionBar
                  count={selected.length}
                  forecast={selected.reduce(
                    (sum, line) => sum + forecastOf(line),
                    0
                  )}
                  onExport={() => {
                    downloadLinesCsv(selected)
                    notify(
                      "Lines exported",
                      `${plural(selected.length, "line")} saved as CSV.`
                    )
                    afterBulk()
                  }}
                  onDelete={(origin) =>
                    removeLines(
                      selected.map((line) => line.id),
                      origin
                    )
                  }
                  onClear={afterBulk}
                />
              ) : (
                <GridToolbar
                  searchRef={searchRef}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  view={view}
                  onViewChange={setView}
                  groupBy={groupBy}
                  onGroupByChange={setGroupBy}
                  density={density}
                  onDensityChange={setDensity}
                  table={table}
                  inventory={inventory}
                  invCategory={invCategory}
                  invCategories={invData?.categories ?? INVENTORY_CATEGORIES}
                  onInvCategoryChange={setInvCategory}
                />
              )}
              <Separator />
              {!mounted ? (
                // 服务端与 hydration 首帧还不知道视口宽度：先空着，不画宽表。
                <div aria-hidden="true" className="min-h-96" />
              ) : inventory && isMobile ? (
                <MobileInventoryCards
                  lines={shownLines}
                  emptyMessage={emptyMessage}
                />
              ) : (
                <div
                  ref={fadeRef}
                  data-inventory-grid={inventory ? "" : undefined}
                  data-prefill={mounted ? undefined : ""}
                  style={mounted ? undefined : prefillStyle}
                  onScrollCapture={onFadeScroll}
                  className={cn(SCROLL_FADE, PREFILL, FIT.grid)}
                >
                  {/* Sideways only: a narrow screen still gets its bar. */}
                  <DataGridScrollArea
                    orientation="horizontal"
                    className={SCROLL_AREA}
                  >
                    <DataGridTable
                      footerContent={
                        rows.length > 0 && demo !== "loading" ? (
                          inventory ? (
                            <InventoryTotalRow table={table} rows={rows} />
                          ) : (
                          <TotalRow
                            table={table}
                            lines={totals}
                            label={
                              narrowed
                                ? `Total, ${plural(shownLines.length, "line")}`
                                : "Total"
                            }
                          />
                          )
                        ) : undefined
                      }
                    />
                  </DataGridScrollArea>
                </div>
              )}
            </FramePanel>
            {inventory && invData ? (
              <FrameFooter>
                <DataGridPagination
                  sizes={[50]}
                  rowsPerPageLabel="每页行数"
                  previousPageLabel="上一页"
                  nextPageLabel="下一页"
                  info={`{from} - {to} / 共 ${invData.total} 项${
                    invError ? ` · 取数失败：${invError}` : ""
                  }`}
                  className="py-0"
                />
              </FrameFooter>
            ) : null}
          </Frame>
        </ReuiDataGrid>

        <Detached state={overlays}>
          {({ sheetState, sheetOpen, pendingRemoval, removeOpen }) => (
            <>
              <LineSheet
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
                lines={store.lines}
                lineById={store.lineById}
                changes={store.changes}
                reserve={store.reserve}
                actions={sheetActions}
              />

              <DeleteDialog
                open={removeOpen}
                onOpenChange={(open) => {
                  overlays.set({ removeOpen: open })
                  if (!open) comeBack()
                }}
                pending={pendingRemoval}
                fallbackFocus={addLineRef}
              />
            </>
          )}
        </Detached>
      </BudgetActionsProvider>
    </TooltipProvider>
  )
}
