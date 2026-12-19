import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react"
import { type DataGridCellsChangeDetails } from "@/components/reui/data-grid/data-grid"
import { invertDataGridCellsChange } from "@/components/reui/data-grid/data-grid-cell-selection"
import { toast } from "sonner"

import { isWritable, monthOfColumn } from "./cells"
import {
  CONFIDENCE_LABEL,
  CURRENT_USER,
  DEFAULT_INPUTS,
  MONTH_NAMES,
  SECTION_BY_ID,
  TODAY,
  type Confidence,
  type Note,
  type SectionId,
  type StatementInputs,
} from "./data"
import { TOAST_SUCCESS_ICON, TOAST_WARNING_ICON } from "./icons"
import {
  addLine,
  addNote,
  createLine,
  duplicateLine,
  removeLine,
  removeNote,
  renameLine,
  resetLine,
  restoreLine,
  setConfidence,
  snapshotLine,
  updateLine,
  writeForecast,
  type LineValues,
} from "./inputs"
import type { GridRow } from "./rows"

const UNDO_TOAST_MS = 8000
/** Grid writes kept for Ctrl Z. */
const HISTORY_MAX = 50

type CellsChange = DataGridCellsChangeDetails<GridRow>
type Update = (inputs: StatementInputs) => StatementInputs

export function notify(title: string, description: string, undo?: () => void) {
  toast.success(title, {
    icon: TOAST_SUCCESS_ICON,
    description,
    duration: undo ? UNDO_TOAST_MS : undefined,
    action: undo ? { label: "Undo", onClick: undo } : undefined,
  })
}

export function warn(title: string, description: string) {
  toast.warning(title, { icon: TOAST_WARNING_ICON, description })
}

/** Writes typed forecasts; closed months and rollups are skipped. */
function applyCellChanges(
  inputs: StatementInputs,
  changes: CellsChange["changes"]
) {
  let next = inputs
  for (const change of changes) {
    const month = monthOfColumn(change.columnId)
    if (month === null || !isWritable(change.row, change.columnId)) continue
    if (typeof change.value !== "number") continue
    // A contra line reads negative in the grid; its forecast stays positive.
    next = writeForecast(next, change.row.id, month, Math.abs(change.value))
  }
  return next
}

export function useStatementWrites({
  emptyDemo,
  gridRef,
}: {
  /** The empty demo opens with no lines until the first write. */
  emptyDemo: boolean
  /** The grid whose focus scopes Ctrl Z. */
  gridRef: RefObject<HTMLDivElement | null>
}) {
  const [stored, setStored] = useState<StatementInputs>(DEFAULT_INPUTS)
  const [touched, setTouched] = useState(false)
  // Derived, not written: the empty demo shows no lines until something lands.
  const emptied = emptyDemo && !touched
  const inputs = useMemo(
    () => (emptied ? { ...stored, lines: [] } : stored),
    [emptied, stored]
  )
  const nextId = useRef(1)
  const historyRef = useRef<{ undo: CellsChange[]; redo: CellsChange[] }>({
    undo: [],
    redo: [],
  })

  const write = useCallback(
    (update: Update) => {
      if (emptied) setTouched(true)
      setStored((current) =>
        update(emptied ? { ...current, lines: [] } : current)
      )
    },
    [emptied]
  )

  const newId = () => `custom-${nextId.current++}`
  const lineLabel = (id: string) =>
    inputs.lines.find((line) => line.id === id)?.label ?? "The line"
  const restoring = (id: string) => {
    const snapshot = snapshotLine(inputs, id)
    return snapshot
      ? () => write((current) => restoreLine(current, snapshot))
      : undefined
  }

  // Steps back or forward one grid write.
  const replay = useCallback(
    (direction: "undo" | "redo") => {
      const history = historyRef.current
      const from = direction === "undo" ? history.undo : history.redo
      const batch = from.pop()
      if (!batch) return false
      const inverse = invertDataGridCellsChange(batch)
      write((current) => applyCellChanges(current, inverse.changes))
      const to = direction === "undo" ? history.redo : history.undo
      to.push(inverse)
      return true
    },
    [write]
  )

  const handleCellsChange = useCallback(
    (details: CellsChange) => {
      write((current) => applyCellChanges(current, details.changes))
      if (details.changes.length) {
        const history = historyRef.current
        history.undo = [...history.undo, details].slice(-HISTORY_MAX)
        history.redo = []
      }
      // A single edit speaks through the grid; a paste or fill reports back.
      if (details.source !== "edit" && details.changes.length > 1) {
        notify(
          "Forecast updated",
          `${details.changes.length} months changed by ${details.source}.`,
          () => replay("undo")
        )
      }
      if (details.rejected.length) {
        warn(
          "Some cells kept their value",
          `${details.rejected.length} ${details.rejected.length === 1 ? "cell is" : "cells are"} closed, derived or not a number.`
        )
      }
    },
    [write, replay]
  )

  // Ctrl or Cmd Z steps back through grid writes, Shift Z or Ctrl Y forward,
  // while the grid holds focus; an open cell editor keeps its own text undo.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return
      const grid = gridRef.current
      const target = event.target
      if (!grid || !(target instanceof HTMLElement)) return
      if (target.closest("input, textarea, [contenteditable=true]")) return
      // A committed edit can hand focus to the page while its cell stays framed.
      const inGrid =
        grid.contains(target) ||
        (target === document.body &&
          grid.querySelector("td[data-cell-focused=true]") !== null)
      if (!inGrid) return
      const key = event.key.toLowerCase()
      const direction =
        key === "z"
          ? event.shiftKey
            ? "redo"
            : "undo"
          : key === "y"
            ? "redo"
            : null
      if (direction && replay(direction)) event.preventDefault()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [gridRef, replay])

  return {
    inputs,
    /** Comparison, tolerance and flags; no undo, the menu shows them. */
    patch: (next: Partial<Omit<StatementInputs, "lines">>) =>
      write((current) => ({ ...current, ...next })),
    handleCellsChange,
    lineLabel,
    /** Adds a blank line, named in the grid, and returns its id; it
     *  reports once it has a name. */
    addLine: (section: SectionId) => {
      const id = newId()
      write((current) => addLine(current, id, section))
      return id
    },
    nameLine: (id: string, label: string) => {
      const section = inputs.lines.find((line) => line.id === id)?.section
      write((current) => renameLine(current, id, label))
      notify(
        "Line added",
        `${label} joins ${(section && SECTION_BY_ID.get(section)?.label) ?? "its section"}.`,
        () => write((current) => removeLine(current, id))
      )
    },
    /** Adds the line the New Line form filled in, and returns its id. */
    createLine: (values: LineValues) => {
      const id = newId()
      write((current) => createLine(current, id, values))
      notify(
        "Line added",
        `${values.label} joins ${SECTION_BY_ID.get(values.section)?.label ?? "its section"}.`,
        () => write((current) => removeLine(current, id))
      )
      return id
    },
    /** A blank line left unnamed goes without a word. */
    discardLine: (id: string) => write((current) => removeLine(current, id)),
    updateLine: (id: string, values: LineValues) => {
      const undo = restoring(id)
      write((current) => updateLine(current, id, values))
      notify(
        "Line saved",
        `${values.label}, forecast October to December.`,
        undo
      )
    },
    removeLine: (id: string) => {
      const label = lineLabel(id)
      const undo = restoring(id)
      write((current) => removeLine(current, id))
      notify("Line removed", `${label} left the statement.`, undo)
    },
    duplicateLine: (id: string) => {
      const copy = newId()
      write((current) => duplicateLine(current, id, copy))
      notify(
        "Line duplicated",
        `${lineLabel(id)} Copy sits right under it.`,
        () => write((current) => removeLine(current, copy))
      )
    },
    resetLine: (id: string) => {
      const undo = restoring(id)
      write((current) => resetLine(current, id))
      notify(
        "Line reset",
        `${lineLabel(id)} is back to the demo forecast.`,
        undo
      )
    },
    changeConfidence: (id: string, confidence: Confidence) => {
      const before = inputs.lines.find((line) => line.id === id)?.confidence
      if (before === undefined || before === confidence) return
      write((current) => setConfidence(current, id, confidence))
      notify(
        "Confidence set",
        `${lineLabel(id)} forecast now ${CONFIDENCE_LABEL[confidence].toLowerCase()} confidence.`,
        () => write((current) => setConfidence(current, id, before))
      )
    },
    addNote: (id: string, month: number, text: string) => {
      const note: Note = {
        id: `${id}-note-${newId()}`,
        month,
        authorId: CURRENT_USER,
        text,
        date: TODAY,
      }
      write((current) => addNote(current, id, note))
      notify("Note added", `${lineLabel(id)}, ${MONTH_NAMES[month]}.`, () =>
        write((current) => removeNote(current, id, note.id))
      )
    },
    removeNote: (id: string, note: Note) => {
      write((current) => removeNote(current, id, note.id))
      notify(
        "Note removed",
        `${lineLabel(id)}, ${MONTH_NAMES[note.month]}.`,
        () => write((current) => addNote(current, id, note))
      )
    },
    /** Back to the demo figures; old cell writes would land on them, so
     *  history starts over. */
    resetAll: () => {
      const before = inputs
      write(() => DEFAULT_INPUTS)
      historyRef.current = { undo: [], redo: [] }
      notify("Statement reset", "Every line is back to the demo figures.", () =>
        write(() => before)
      )
    },
  }
}
