import { createContext, useContext } from "react"

import type { GridRow, SectionId } from "./rows"

/** Everything a cell can ask the view to do; columns stay free of state. */
export interface ProFormaActions {
  focusYear: number
  onFocusYear: (year: number) => void
  /** Opens the add form in a sheet. */
  onAddLine: (section: SectionId) => void
  /** Adds a blank line in place and opens its name for typing. */
  onQuickAdd: (section: SectionId) => void
  /** Opens a line in the sheet to be read. */
  onViewLine: (row: GridRow) => void
  onEditLine: (row: GridRow) => void
  onDuplicateLine: (row: GridRow) => void
  onResetLine: (row: GridRow) => void
  onRemoveLine: (row: GridRow) => void
  onCopyRow: (row: GridRow) => void
  onChangeBasis: (row: GridRow, basis: string) => void
}

export const ProFormaActionsContext = createContext<ProFormaActions | null>(
  null
)

export function useProFormaActions() {
  const actions = useContext(ProFormaActionsContext)
  if (!actions) throw new Error("Pro forma cells need ProFormaActionsContext")
  return actions
}
