import { useCallback, useEffect, type RefObject } from "react"
import { type DataGridCellSelectionApi } from "@/components/reui/data-grid/data-grid-cell-selection"
import { createPortal } from "react-dom"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  useDetachedState,
  useDetachedValue,
  type DetachedState,
} from "@/hooks/use-detached-state"

/**
 * A typed cell the grid refused, said where it was typed. The grid's own
 * editor closes on every commit and reports a refusal back to the view; one
 * from Enter or Tab reopens on its cell with the text as typed, marked
 * invalid, and a tooltip over it says why, as a form field says it under
 * itself. Typing checks the text again; Escape, or a commit that passes, ends
 * it. A tooltip adds nothing to the row, which a message under it would move.
 */

export const CELL_EDITOR = "input[data-slot=data-grid-cell-editor]"
const REFUSAL_ID = "dga7-cell-refusal"

interface CellRefusal {
  rowId: string
  columnId: string
  /** The text as typed, put back in the reopened editor. */
  raw: string
  /** Why, or null once the text typed since passes. */
  message: string | null
  /** The cell's check, run again as the text changes. */
  check: (text: string) => string | null
  /** The reopened editor, once it is in the document. */
  editor: HTMLInputElement | null
}

interface RefusalState {
  refusal: CellRefusal | null
}

/** The editor reads its own text: the native setter, as the grid's other
 *  write to it (the blank on a zero) does. */
function writeText(editor: HTMLInputElement, text: string) {
  Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set?.call(editor, text)
}

function markEditor(editor: HTMLInputElement, message: string | null) {
  if (message) {
    editor.setAttribute("aria-invalid", "true")
    editor.setAttribute("aria-describedby", REFUSAL_ID)
  } else {
    editor.removeAttribute("aria-invalid")
    editor.removeAttribute("aria-describedby")
  }
}

/** The focused cell's row and column, where the grid opens its editor. */
function focusedCell(grid: HTMLElement) {
  const cell = grid.querySelector<HTMLElement>("td[data-cell-focused]")
  return {
    rowId: cell?.closest<HTMLElement>("tr[data-row-id]")?.dataset.rowId,
    columnId: cell?.dataset.colId,
  }
}

export function useCellRefusal(
  gridRef: RefObject<HTMLElement | null>,
  selectionRef: RefObject<DataGridCellSelectionApi | null>
) {
  const store = useDetachedState<RefusalState>({ refusal: null })

  useEffect(() => {
    const grid = gridRef.current
    if (!grid) return

    const onInput = (event: Event) => {
      const { refusal } = store.get()
      const editor = refusal?.editor
      if (!refusal || !editor || editor !== event.currentTarget) return
      const message = refusal.check(editor.value)
      markEditor(editor, message)
      store.set({ refusal: { ...refusal, message } })
    }

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        const { refusal } = store.get()
        if (!refusal) return
        for (const node of record.removedNodes) {
          if (node === refusal.editor) store.set({ refusal: null })
        }
        if (refusal.editor) continue
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLInputElement) || !node.matches(CELL_EDITOR))
            continue
          // Another cell's editor: the refusal is over.
          const at = focusedCell(grid)
          if (at.rowId !== refusal.rowId || at.columnId !== refusal.columnId) {
            store.set({ refusal: null })
            return
          }
          writeText(node, refusal.raw)
          markEditor(node, refusal.message)
          node.addEventListener("input", onInput)
          store.set({ refusal: { ...refusal, editor: node } })
        }
      }
    })
    observer.observe(grid, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [gridRef, store])

  /** Reopens a refused cell's editor on what was typed, and says why.
   *  False when the check passes the text after all. */
  const refuse = useCallback(
    (
      rejection: { rowId: string; columnId: string; raw: string },
      check: (text: string) => string | null
    ) => {
      const message = check(rejection.raw)
      if (!message) return false
      store.set({ refusal: { ...rejection, message, check, editor: null } })
      // The grid has closed the editor and, a frame on, takes the focus
      // back to the table; the editor reopens after that.
      requestAnimationFrame(() =>
        selectionRef.current?.focusCell(rejection.rowId, rejection.columnId, {
          edit: true,
        })
      )
      return true
    },
    [selectionRef, store]
  )

  return { store, refuse }
}

/** The tooltip over a refused editor. Its anchor takes the editor's box,
 *  which the grid lays flush over the cell. */
export function CellRefusalTooltip({
  store,
}: {
  store: DetachedState<RefusalState>
}) {
  const refusal = useDetachedValue(store, (value) => value.refusal)
  const editor = refusal?.editor
  if (!editor?.parentElement || !refusal?.message) return null
  const { left, top, width, minHeight } = editor.style
  return createPortal(
    <Tooltip open>
      <TooltipTrigger
        render={
          <span
            aria-hidden
            className="pointer-events-none absolute"
            style={{ left, top, width, height: minHeight }}
          />
        }
      />
      <TooltipContent id={REFUSAL_ID}>{refusal.message}</TooltipContent>
    </Tooltip>,
    editor.parentElement
  )
}
