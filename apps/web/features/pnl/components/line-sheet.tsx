import { useRef, type ReactNode } from "react"

import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"

import { type CompareBase, type Confidence, type Note } from "./data"
import type { LineValues } from "./inputs"
import type { LineFigures } from "./model"
import { ID, SHEET_SHELL, type LineSheetState } from "./line-sheet-shared"
import { LineForm } from "./line-sheet-form"
import { LineView } from "./line-sheet-view"

export type { LineSheetState } from "./line-sheet-shared"

export function LineSheet({
  state,
  item,
  compare,
  tolerance,
  open,
  onOpenChange,
  onEdit,
  onRemove,
  onSave,
  onConfidenceChange,
  onAddNote,
  onRemoveNote,
  finalFocus,
}: {
  /** Kept while the sheet animates out, so its copy holds. */
  state: LineSheetState | null
  /** The line state.id names; null once it is removed, and on New Line. */
  item: LineFigures | null
  compare: CompareBase
  tolerance: number
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: (id: string) => void
  onRemove: (id: string) => void
  onSave: (values: LineValues) => void
  onConfidenceChange: (id: string, value: Confidence) => void
  onAddNote: (id: string, month: number, text: string) => void
  onRemoveNote: (id: string, note: Note) => void
  finalFocus: () => HTMLElement | boolean
}) {
  const popupRef = useRef<HTMLDivElement>(null)

  let body: ReactNode = <SheetTitle className="sr-only">Line</SheetTitle>
  if (state?.mode === "view" && item)
    body = (
      <LineView
        key={item.line.id}
        item={item}
        compare={compare}
        tolerance={tolerance}
        onEdit={() => onEdit(item.line.id)}
        onRemove={() => onRemove(item.line.id)}
        onConfidenceChange={(value) => onConfidenceChange(item.line.id, value)}
        onAddNote={(month, text) => onAddNote(item.line.id, month, text)}
        onRemoveNote={(note) => onRemoveNote(item.line.id, note)}
      />
    )
  else if (state?.mode === "edit" && item)
    body = <LineForm key={`edit-${item.line.id}`} item={item} onSave={onSave} />
  else if (state?.mode === "create")
    body = <LineForm key="create" item={null} onSave={onSave} />

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={popupRef}
        side="right"
        showCloseButton={false}
        initialFocus={() =>
          popupRef.current?.querySelector<HTMLElement>(`#${ID}-name`) ?? true
        }
        finalFocus={finalFocus}
        className={SHEET_SHELL}
      >
        {body}
      </SheetContent>
    </Sheet>
  )
}
