import type { LineDraft } from "./budget-store"
import type { Amounts } from "./data"
import type { LineValues } from "./line-form-fields"

export type SheetTab = "overview" | "decision" | "activity"

/** Cover or release by the line's balance, change what is left, or hold
 *  the vendor to the plan. */
export type Decision = "move" | "adjust" | "hold"

export type SheetState =
  | { mode: "view"; lineId: string; tab: SheetTab; decision?: Decision }
  /** preset: what a group's Add Line picks before the form opens. */
  | { mode: "create"; preset?: Partial<LineValues> }
  /** from: the line whose view opened the form, so Back returns there. */
  | { mode: "edit"; lineId: string; from?: string }

export interface DecisionDraft {
  decision: Decision
  /** What is left after the decision. */
  left: Amounts
  note: string
}

/** The floating inset shell, held off every edge; its geometry takes the
 *  Sheet's side variant, so it replaces an installed Sheet's own. */
export const SHEET_SHELL =
  "left-auto flex flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none data-[side=right]:inset-y-4 data-[side=right]:right-4 data-[side=right]:h-[calc(100svh-2rem)] data-[side=right]:w-[min(36rem,calc(100vw-2rem))] data-[side=right]:sm:max-w-none"

/** Pinned under the scrolling body, 16px on every side like the header. */
export const SHEET_FOOTER =
  "bg-muted flex shrink-0 flex-wrap items-center gap-2 border-t p-4"

/** Only the body scrolls; header band, tabs and footer stay put. */
export const SHEET_BODY =
  "scroll-fade-y no-scrollbar min-h-0 flex-1 scroll-py-10 overflow-y-auto"

export const FORM_ID = "data-grid-advanced-27-line-form"
export const DECISION_FORM_ID = "data-grid-advanced-27-decision-form"
export const PREFIX = "dga27-line"
export const DECISION_PREFIX = "dga27-decision"

export const TABS: { value: SheetTab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "decision", label: "Decision" },
  { value: "activity", label: "Activity" },
]

export interface SheetActions {
  onTabChange: (tab: SheetTab) => void
  /** Another line, from the vendor's list. */
  onOpenLine: (lineId: string) => void
  onEditLine: (lineId: string, from?: string) => void
  /** Back to a line's view. */
  onBackToView: (lineId: string) => void
  onCreateLine: (draft: LineDraft) => void
  onSaveLine: (lineId: string, draft: LineDraft) => void
  onRemoveLine: (lineId: string) => void
  onDecide: (lineId: string, draft: DecisionDraft) => void
}
