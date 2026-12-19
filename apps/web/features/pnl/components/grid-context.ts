import { createContext, useContext } from "react"

import type { ChartModel } from "./chart-model"
import type { CompareBase, Confidence, SectionId } from "./data"
import type { Statement } from "./model"
import type { FocusId, GridRow } from "./rows"

/** Everything a cell or header can ask the view; columns stay free of state. */
export interface StatementActions {
  statement: Statement
  compare: CompareBase
  onCompareChange: (compare: CompareBase) => void
  tolerance: number
  /** Whether month cells carry their variance flags. */
  flags: boolean
  /** The row the chart band draws. */
  focus: FocusId
  chart: ChartModel | null
  onFocus: (id: FocusId) => void
  /** A month lit top to bottom, from its bar; null when none. */
  pinnedMonth: number | null
  onPinMonth: (month: number | null) => void
  onViewLine: (id: string) => void
  /** Adds a blank line under a section, its name typed in place. */
  onAddLine: (section: SectionId) => void
  /** The new line whose name is being typed; null when none. */
  naming: string | null
  onNameLine: (id: string, label: string) => void
  onDiscardLine: (id: string) => void
  onEditLine: (id: string) => void
  onDuplicateLine: (id: string) => void
  onResetLine: (id: string) => void
  onRemoveLine: (id: string) => void
  onCopyRow: (row: GridRow) => void
  onConfidenceChange: (id: string, confidence: Confidence) => void
}

export const StatementActionsContext = createContext<StatementActions | null>(
  null
)

export function useStatementActions() {
  const actions = useContext(StatementActionsContext)
  if (!actions) throw new Error("Statement cells need StatementActionsContext")
  return actions
}
