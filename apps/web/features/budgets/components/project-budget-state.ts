"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type {
  ExpandedState,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table"
import { toast } from "sonner"

import { useDetachedState } from "@/hooks/use-detached-state"

import type { GroupBy } from "./budget-rows"
import { useBudgetStore } from "./budget-store"
import { useDemoState } from "./demo-state"
import type { Density, LineView } from "./grid-toolbar"
import {
  rowsToLines,
  type InventoryQuery,
  type InventoryRowsPayload,
} from "./inventory-data"
import { INVENTORY_LINES } from "./inventory-lines-stub"
import { summaryToTiles } from "./kpi-real"
import {
  DEFAULT_EXPANDED,
  DEMO_STATES,
  NO_FORECAST,
  NO_OVERLAYS,
  type SyncResponse,
  type SyncTarget,
} from "./project-budget-constants"
import { waitForInventorySync } from "./project-budget-io"
import { useScrollFade } from "./scroll-fade"
import { useInventoryRows } from "./use-inventory-rows"

export type ProjectBudgetStateInput = {
  inventory: boolean
  material: boolean
  initialData?: InventoryRowsPayload
  initialSearch?: string
  demoInventory: boolean
}

/** All of the view's state, the inventory fetch and the detached overlay
 *  state. The actions and the table read it; it holds no JSX. */
export function useProjectBudgetState({
  inventory,
  material,
  initialData,
  initialSearch,
  demoInventory,
}: ProjectBudgetStateInput) {
  const demo = useDemoState(DEMO_STATES)
  const [retried, setRetried] = useState(false)
  const failed = demo === "error" && !retried
  const [searchQuery, setSearchQuery] = useState(initialSearch ?? "")
  const [view, setView] = useState<LineView | null>(null)
  const [groupBy, setGroupBy] = useState<GroupBy>("workstream")
  const [invCategory, setInvCategory] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<ExpandedState>(DEFAULT_EXPANDED)
  // 库存页默认按物料名称升序，财务 demo 保持无默认排序。
  const [sorting, setSorting] = useState<SortingState>(
    inventory ? [{ id: "name", desc: false }] : []
  )
  // 筛选/排序/分页都发服务端，在同一份全量行上做；不再只筛当前 50 行。
  const invQuery = useMemo<InventoryQuery>(
    () => ({
      status: view ?? undefined,
      category: invCategory ?? undefined,
      search: searchQuery.trim() || undefined,
      sort: sorting[0]?.id ?? "name",
      dir: sorting[0]?.desc ? "desc" : "asc",
    }),
    [view, invCategory, searchQuery, sorting]
  )
  const {
    data: fetchedData,
    error: invError,
    page: invPage,
    pageSize: invPageSize,
    goToPage,
    reload: reloadInventory,
  } = useInventoryRows(
    material ? "raw" : "product",
    inventory,
    initialData,
    invQuery
  )
  const invData = fetchedData ?? initialData
  // 产品页第三卡是真有的安全库存；原材料页没有这个口径，仍是到货待检。
  const thirdIsSafety = inventory && !material
  const invTiles = invData ? summaryToTiles(invData.summary) : undefined
  const invLines = useMemo(
    () =>
      invData
        ? rowsToLines(invData.rows)
        : inventory
          ? demoInventory
            ? INVENTORY_LINES
            : []
          : undefined,
    [invData, inventory, demoInventory]
  )
  const store = useBudgetStore(inventory, invLines)

  // 库存页没有「手工新增一行」这回事：数是采购中心从 NC 同步来的，所以表头那个
  // 位置放的是「上传同步」，点一下触发上游同步再重取本页。
  //
  // 两条链路的节奏不一样（见 /api/inventory/sync 的注释）：原材料会等到跑完才返回，
  // 产品只在后台发起、需轮询到 running=false 再刷新 —— 否则刷到的还是旧数。
  const [syncing, setSyncing] = useState(false)
  const syncInventory = useCallback(async () => {
    if (syncing) return
    const target: SyncTarget = material ? "raw" : "product"
    setSyncing(true)
    try {
      const res = await fetch(`/api/inventory/sync?target=${target}`, {
        method: "POST",
      })
      const json = (await res.json()) as SyncResponse
      if (!res.ok || json.ok === false) {
        throw new Error(json.message ?? `同步失败 HTTP ${res.status}`)
      }

      if (json.running) {
        const finished = await waitForInventorySync(target)
        if (!finished) {
          toast.info("同步还在后台跑", {
            description: "上桥一轮约 20 秒，完成后刷新页面即可看到最新库存。",
          })
        }
      }

      reloadInventory()
      toast.success(json.skipped === "fresh" ? "数据已是最新" : "库存已同步", {
        description: json.message,
      })
    } catch (error) {
      toast.error("同步失败", {
        description: error instanceof Error ? error.message : "请稍后重试。",
      })
    } finally {
      setSyncing(false)
    }
  }, [material, reloadInventory, syncing])

  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [density, setDensity] = useState<Density>("compact")
  // The line whose Forecast popover is open; each cell reads only its own.
  const forecast = useDetachedState(NO_FORECAST)
  // The sheet mounts closed; its state is kept after close for the exit.
  const overlays = useDetachedState(NO_OVERLAYS)

  const searchRef = useRef<HTMLInputElement>(null)
  const { ref: fadeRef, onScrollCapture: onFadeScroll } = useScrollFade()
  // A line just added, brought into view once its group has opened.
  const [revealId, setRevealId] = useState<string | null>(null)
  useEffect(() => {
    if (!revealId) return
    const frame = requestAnimationFrame(() => {
      const viewport = fadeRef.current?.querySelector<HTMLElement>(
        '[data-slot="scroll-area-viewport"]'
      )
      const row = viewport?.querySelector(`[data-row-id="${revealId}"]`)
      if (viewport && row) {
        // Clear of the sticky header and total, not just inside the box.
        const box = viewport.getBoundingClientRect()
        const top =
          box.top + (viewport.querySelector("thead")?.offsetHeight ?? 0)
        const bottom =
          box.bottom - (viewport.querySelector("tfoot")?.offsetHeight ?? 0)
        const { top: rowTop, bottom: rowBottom } = row.getBoundingClientRect()
        if (rowBottom > bottom) viewport.scrollTop += rowBottom - bottom
        else if (rowTop < top) viewport.scrollTop -= top - rowTop
      }
      setRevealId(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [revealId, fadeRef])
  const originRef = useRef<HTMLElement | null>(null)
  // The header's Add Line: where focus goes once a deleted line's row is gone.
  const addLineRef = useRef<HTMLButtonElement>(null)
  // A dialog that starts in the sheet closes it first; the dialog owns focus.
  const steppingAsideRef = useRef(false)
  // Set when the sheet should come back once the dialog closes.
  const reopenSheetRef = useRef(false)
  // Set when a bar action closes the bar, so focus lands on search.
  const restoreFocusRef = useRef(false)
  // The actions read the newest store through a ref, so they stay stable.
  const storeRef = useRef(store)
  useEffect(() => {
    storeRef.current = store
  })

  // "/" jumps to search, unless the reader is already typing somewhere.
  useEffect(() => {
    const onSlash = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey)
        return
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, select, [role=dialog]"))
      )
        return
      event.preventDefault()
      searchRef.current?.focus()
    }
    document.addEventListener("keydown", onSlash)
    return () => document.removeEventListener("keydown", onSlash)
  }, [])

  return {
    demo,
    retried,
    setRetried,
    failed,
    searchQuery,
    setSearchQuery,
    view,
    setView,
    groupBy,
    setGroupBy,
    invCategory,
    setInvCategory,
    expanded,
    setExpanded,
    sorting,
    setSorting,
    invError,
    invPage,
    invPageSize,
    goToPage,
    reloadInventory,
    invData,
    thirdIsSafety,
    invTiles,
    store,
    syncing,
    syncInventory,
    rowSelection,
    setRowSelection,
    density,
    setDensity,
    forecast,
    overlays,
    searchRef,
    addLineRef,
    originRef,
    steppingAsideRef,
    reopenSheetRef,
    restoreFocusRef,
    storeRef,
    revealId,
    setRevealId,
    fadeRef,
    onFadeScroll,
  }
}

export type ProjectBudgetState = ReturnType<typeof useProjectBudgetState>
