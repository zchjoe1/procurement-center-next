import { createContext, useContext } from "react"

import { type DetachedState } from "@/hooks/use-detached-state"

import { type Window } from "./burn-math"
import { type Amounts, type Line } from "./data"
import { type LineValues } from "./line-form-fields"

export interface BudgetActions {
  /** 库存页：排期列改显状态，金额列改显吨。 */
  inventory: boolean
  /**
   * The line whose Forecast popover is open, or null. Detached, so opening
   * one re-renders that line's cell and not the grid; a row's menu writes it.
   */
  forecast: DetachedState<{ id: string | null }>
  onApplyForecast: (lineId: string, left: Amounts, reason: string) => void
  /** The months the schedule column spans, over every line. */
  schedule: Window
  onView: (lineId: string, origin: HTMLElement) => void
  /** Opens the line on its spend and change log. */
  onActivity: (lineId: string, origin: HTMLElement) => void
  onEdit: (lineId: string, origin: HTMLElement) => void
  /** Opens the decision on covering an overrun or releasing savings. */
  onMove: (lineId: string, origin: HTMLElement) => void
  onRemove: (lineId: string, origin: HTMLElement) => void
  /** Opens Add Line with a group's workstream or vendor already picked. */
  onAddLine: (preset: Partial<LineValues>, origin: HTMLElement) => void
  onExport: (lines: Line[]) => void
}

const BudgetActionsContext = createContext<BudgetActions | null>(null)

export const BudgetActionsProvider = BudgetActionsContext.Provider

export function useBudgetActions() {
  const actions = useContext(BudgetActionsContext)
  if (!actions) throw new Error("useBudgetActions needs BudgetActionsProvider")
  return actions
}
