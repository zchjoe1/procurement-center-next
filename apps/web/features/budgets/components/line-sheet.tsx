import { useMemo, useRef, useState, type ReactNode } from "react"

import { cn } from "cn"

import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet"

import { type Change, type Line } from "./data"
import { LineForm } from "./line-sheet-form"
import { LineViewPanel } from "./line-sheet-view"
import {
  PREFIX,
  SHEET_SHELL,
  type SheetActions,
  type SheetState,
} from "./line-sheet-shared"
import { FIELD_LABEL_LINE } from "./value-faces"

export type {
  Decision,
  DecisionDraft,
  SheetActions,
  SheetState,
  SheetTab,
} from "./line-sheet-shared"

export function LineSheet({
  state,
  open,
  onOpenChange,
  finalFocus,
  lines,
  lineById,
  changes,
  reserve,
  actions,
}: {
  /** The retained state: still set while the sheet animates out. */
  state: SheetState | null
  open: boolean
  onOpenChange: (open: boolean) => void
  finalFocus: () => HTMLElement | boolean
  lines: Line[]
  lineById: Map<string, Line>
  changes: Change[]
  reserve: number
  actions: SheetActions
}) {
  const popupRef = useRef<HTMLDivElement>(null)
  const viewing = state?.mode === "view"
  // Out of view, the sheet keeps the data it closed on, so a save never
  // redraws the form it just submitted while that form fades out.
  const live = useMemo(
    () => ({ lines, lineById, changes, reserve }),
    [lines, lineById, changes, reserve]
  )
  const [shown, setShown] = useState(live)
  if (open && shown !== live) setShown(live)

  let body: ReactNode = <SheetTitle className="sr-only">Line</SheetTitle>
  if (state?.mode === "create") {
    body = (
      <LineForm
        key="create"
        line={null}
        preset={state.preset}
        actions={actions}
      />
    )
  } else if (state?.mode === "edit") {
    const line = shown.lineById.get(state.lineId)
    if (line)
      body = (
        <LineForm
          key={`edit-${line.id}`}
          line={line}
          from={state.from}
          actions={actions}
        />
      )
  } else if (state?.mode === "view") {
    const line = shown.lineById.get(state.lineId)
    if (line)
      body = (
        <LineViewPanel
          key={line.id}
          line={line}
          lines={shown.lines}
          tab={state.tab}
          decision={state.decision}
          changes={shown.changes
            .filter((change) => change.lineId === line.id)
            .reverse()}
          reserve={shown.reserve}
          actions={actions}
        />
      )
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={popupRef}
        side="right"
        showCloseButton={false}
        // The view focuses the panel itself; a form opens on its name.
        initialFocus={() =>
          viewing
            ? (popupRef.current ?? true)
            : (popupRef.current?.querySelector<HTMLElement>(
                `#${PREFIX}-name`
              ) ?? true)
        }
        finalFocus={finalFocus}
        className={cn(SHEET_SHELL, FIELD_LABEL_LINE)}
      >
        {body}
      </SheetContent>
    </Sheet>
  )
}
