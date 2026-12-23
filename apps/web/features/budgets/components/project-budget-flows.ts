"use client"

import { useCallback, useMemo } from "react"

import { type BudgetActions } from "./budget-context"
import {
  budgetOf,
  forecastOf,
  fundedPlanOf,
  overUnderOf,
  shortfallOf,
} from "./budget-math"
import { downloadLinesCsv } from "./budget-export"
import { groupRowId } from "./budget-rows"
import { type LineDraft } from "./budget-store"
import type { Amounts } from "./data"
import type { PendingRemoval } from "./delete-dialog"
import { formatMoney, plural } from "./format"
import {
  type DecisionDraft,
  type SheetActions,
  type SheetState,
} from "./line-sheet"
import { moveDetail, notify } from "./project-budget-io"
import type { ProjectBudgetState } from "./project-budget-state"
import type { ProjectBudgetTable } from "./project-budget-table"
import { spokenOverUnder } from "./value-faces"

export type ProjectBudgetFlowsInput = {
  state: ProjectBudgetState
  table: ProjectBudgetTable
  inventory: boolean
}

/** The sheet, dialog, bulk and forecast flows. Their state lives in the
 *  detached overlays so the grid does not re-render when one opens. */
export function useProjectBudgetFlows({
  state,
  table,
  inventory,
}: ProjectBudgetFlowsInput) {
  const {
    setSearchQuery,
    setView,
    setInvCategory,
    setExpanded,
    setRowSelection,
    forecast,
    overlays,
    store,
    storeRef,
    originRef,
    steppingAsideRef,
    reopenSheetRef,
    setRevealId,
  } = state
  const { schedule } = table

  // ── Sheet and dialog flows ──

  const openSheet = useCallback(
    (state: SheetState, origin: HTMLElement | null) => {
      if (origin) originRef.current = origin
      overlays.set({ sheetState: state, sheetOpen: true })
    },
    [overlays, originRef]
  )

  /** A sheet in the way of a dialog steps aside and comes back after. */
  const stepAside = useCallback(() => {
    if (!overlays.get().sheetOpen) return
    steppingAsideRef.current = true
    reopenSheetRef.current = true
    overlays.set({ sheetOpen: false })
  }, [overlays, steppingAsideRef, reopenSheetRef])

  const comeBack = useCallback(() => {
    if (!reopenSheetRef.current) return
    reopenSheetRef.current = false
    overlays.set({ sheetOpen: true })
  }, [overlays, reopenSheetRef])

  const removeLines = useCallback(
    (ids: string[], origin: HTMLElement | null) => {
      const picked = ids.flatMap((id) => {
        const line = storeRef.current.lineById.get(id)
        return line ? [line] : []
      })
      if (picked.length === 0) return
      const one = picked.length === 1 ? picked[0] : null
      const budget = picked.reduce((sum, line) => sum + budgetOf(line), 0)
      const pendingRemoval: PendingRemoval = {
        title: one
          ? "Delete Line?"
          : `Delete ${plural(picked.length, "Line")}?`,
        description: one
          ? `${one.name} and its ${formatMoney(budget)} budget leave the project.`
          : `Their ${formatMoney(budget)} budget leaves the project.`,
        confirmLabel: "Delete",
        origin,
        onConfirm: () => {
          const { undo } = storeRef.current.removeLines(ids)
          setRowSelection({})
          // The sheet stays shut when its own line is gone.
          const open = overlays.get().sheetState
          if (open && open.mode !== "create" && ids.includes(open.lineId))
            reopenSheetRef.current = false
          overlays.set({ removeOpen: false })
          comeBack()
          notify(
            one ? "Line deleted" : `${plural(picked.length, "line")} deleted`,
            one
              ? `${one.name} left the budget.`
              : `${formatMoney(budget)} left the budget.`,
            undo
          )
        },
      }
      stepAside()
      overlays.set({ pendingRemoval, removeOpen: true })
    },
    [comeBack, stepAside, overlays, storeRef, setRowSelection, reopenSheetRef]
  )

  const budgetActions = useMemo<BudgetActions>(
    () => ({
      inventory,
      forecast,
      schedule,
      onApplyForecast: (lineId: string, left: Amounts, reason: string) => {
        const line = storeRef.current.lineById.get(lineId)
        if (!line) return
        const next = { ...line, left }
        const { undo } = storeRef.current.writeLine(next, {
          kind: "forecast",
          note: reason || "Forecast updated",
          detail: `${formatMoney(forecastOf(line))} to ${formatMoney(forecastOf(next))}`,
        })
        notify(
          "Forecast updated",
          `${line.name} is now ${spokenOverUnder(overUnderOf(next))}.`,
          undo
        )
      },
      onView: (lineId, origin) =>
        openSheet({ mode: "view", lineId, tab: "overview" }, origin),
      onActivity: (lineId, origin) =>
        openSheet({ mode: "view", lineId, tab: "activity" }, origin),
      onEdit: (lineId, origin) => openSheet({ mode: "edit", lineId }, origin),
      onMove: (lineId, origin) =>
        openSheet(
          { mode: "view", lineId, tab: "decision", decision: "move" },
          origin
        ),
      onRemove: (lineId, origin) => removeLines([lineId], origin),
      onAddLine: (preset, origin) =>
        openSheet({ mode: "create", preset }, origin),
      onExport: (lines) => {
        downloadLinesCsv(lines)
        notify(
          "Lines exported",
          `${plural(lines.length, "line")} saved as CSV.`
        )
      },
    }),
    [inventory, forecast, schedule, openSheet, removeLines, storeRef]
  )

  const decide = (lineId: string, draft: DecisionDraft) => {
    const line = store.lineById.get(lineId)
    if (!line) return
    if (draft.decision === "move") {
      const shortfall = shortfallOf(line)
      const covering = shortfall > 0
      const { undo } = store.writeLine(
        { ...line, plan: fundedPlanOf(line) },
        {
          kind: covering ? "cover" : "release",
          note: draft.note,
          detail: moveDetail(line, Math.abs(shortfall), covering),
        },
        -shortfall
      )
      notify(
        covering ? "Overrun covered" : "Savings released",
        `${line.name}, ${formatMoney(store.reserve - shortfall)} contingency left.`,
        undo
      )
    } else {
      const next = { ...line, left: draft.left }
      const held = draft.decision === "hold"
      const { undo } = store.writeLine(next, {
        kind: held ? "held" : "forecast",
        note: draft.note || "Forecast updated",
        detail: `${formatMoney(forecastOf(line))} to ${formatMoney(forecastOf(next))}`,
      })
      notify(
        held ? "Held to plan" : "Forecast updated",
        `${line.name} is now ${spokenOverUnder(overUnderOf(next))}.`,
        undo
      )
    }
    overlays.set({ sheetOpen: false })
  }

  const showLine = (lineId: string) =>
    overlays.set({ sheetState: { mode: "view", lineId, tab: "overview" } })

  const sheetActions: SheetActions = {
    onTabChange: (tab) =>
      overlays.set(({ sheetState }) =>
        sheetState?.mode === "view"
          ? { sheetState: { ...sheetState, tab, decision: undefined } }
          : {}
      ),
    onOpenLine: showLine,
    onEditLine: (lineId, from) =>
      overlays.set({ sheetState: { mode: "edit", lineId, from } }),
    onBackToView: showLine,
    onCreateLine: (draft: LineDraft) => {
      const { line, undo } = store.createLine(draft)
      overlays.set({ sheetOpen: false })
      // The new line's group opens, so it shows where it landed.
      setExpanded((current) =>
        current === true
          ? current
          : {
              ...current,
              [groupRowId("workstream", line.workstream)]: true,
              [groupRowId("vendor", line.vendorId)]: true,
            }
      )
      setRevealId(line.id)
      notify(
        "Line added",
        `${line.name}, ${formatMoney(budgetOf(line))} budget.`,
        undo
      )
    },
    onSaveLine: (lineId, draft) => {
      const { line, undo } = store.updateLine(lineId, draft)
      const { sheetState } = overlays.get()
      const from = sheetState?.mode === "edit" ? sheetState.from : undefined
      if (from) showLine(from)
      else overlays.set({ sheetOpen: false })
      notify(
        "Line saved",
        `${line.name}, ${formatMoney(budgetOf(line))} budget.`,
        undo
      )
    },
    onRemoveLine: (lineId) => removeLines([lineId], originRef.current),
    onDecide: decide,
  }

  const clearFilters = () => {
    setSearchQuery("")
    setView(null)
    setInvCategory(null)
  }

  const addLine = (origin: HTMLElement) => openSheet({ mode: "create" }, origin)

  return {
    budgetActions,
    sheetActions,
    removeLines,
    addLine,
    clearFilters,
    comeBack,
  }
}
