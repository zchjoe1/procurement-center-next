import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { type DataGridRowStatus } from "@/components/reui/data-grid/data-grid"

import { budgetOf } from "./budget-math"
import {
  CHANGES,
  CURRENT_USER,
  LINES,
  RESERVE,
  TODAY,
  type Amounts,
  type Change,
  type ChangeKind,
  type Line,
  type LineStatus,
  type PersonId,
  type Unit,
  type VendorId,
  type WorkstreamId,
} from "./data"
import { formatMoney } from "./format"
import { INVENTORY_LINES, type InventoryLine } from "./inventory-lines-stub"

/** What the line form saves; numbers are whole and never below zero. */
export interface LineDraft {
  name: string
  workstream: WorkstreamId
  /** The plan's first and last day, as ISO days. */
  start: string
  end: string
  vendorId: VendorId
  ownerId: PersonId | null
  status: LineStatus
  hours: number
  rate: number
  qty: number
  unit: Unit
  price: number
  fixed: number
}

interface Snapshot {
  lines: Line[]
  reserve: number
  changes: Change[]
}

const SEED: Snapshot = { lines: LINES, reserve: RESERVE, changes: CHANGES }

const ZERO: Amounts = { hours: 0, qty: 0, fixed: 0 }

interface Note {
  lineId: string
  kind: ChangeKind
  note: string
  detail?: string
}

interface BudgetStore {
  lines: Line[]
  reserve: number
  changes: Change[]
  lineById: Map<string, Line>
  /** Lines added or changed this session, tinted in the grid. */
  marks: Record<string, DataGridRowStatus>
  /** Saves a new version of a line, moves the reserve and logs the note. */
  writeLine: (
    line: Line,
    note: Omit<Note, "lineId">,
    reserveShift?: number
  ) => { undo: () => void }
  createLine: (draft: LineDraft) => { line: Line; undo: () => void }
  updateLine: (id: string, draft: LineDraft) => { line: Line; undo: () => void }
  removeLines: (ids: string[]) => { removed: Line[]; undo: () => void }
  /** 真数据到达时整体替换行集，清掉会话内的改动痕迹。 */
  replaceAll: (lines: Line[]) => void
}

/** The line a draft describes; spend to date never changes here. */
function applyDraft(line: Line, draft: LineDraft): Line {
  const plan = {
    hours: draft.hours,
    rate: draft.rate,
    qty: draft.qty,
    unit: draft.unit,
    price: draft.price,
    fixed: draft.fixed,
  }
  // Not started keeps the whole plan ahead; done has nothing left; in
  // progress keeps its own forecast.
  const left =
    draft.status === "notStarted"
      ? { hours: plan.hours, qty: plan.qty, fixed: plan.fixed }
      : draft.status === "done"
        ? ZERO
        : line.status === "notStarted"
          ? {
              hours: Math.max(0, plan.hours - line.actual.hours),
              qty: Math.max(0, plan.qty - line.actual.qty),
              fixed: Math.max(0, plan.fixed - line.actual.fixed),
            }
          : line.left
  return {
    ...line,
    name: draft.name.trim(),
    workstream: draft.workstream,
    vendorId: draft.vendorId,
    ownerId: draft.vendorId === "inhouse" ? draft.ownerId : null,
    status: draft.status,
    start: draft.start,
    end: draft.end,
    plan,
    left,
  }
}

export function useBudgetStore(
  inventory = false,
  sourceLines?: InventoryLine[]
): BudgetStore {
  // 库存页用库存假数据；默认仍走原财务 demo，老测试与 CRUD 不受影响。
  const [snapshot, setSnapshot] = useState<Snapshot>(
    inventory
      ? {
          // 正式页取数失败时 sourceLines 为空数组，就保持空，不再回落演示行。
          lines: sourceLines ?? INVENTORY_LINES,
          reserve: RESERVE,
          changes: CHANGES,
        }
      : SEED
  )
  // Writes chain within one handler, so each reads the newest state.
  const latest = useRef(snapshot)
  const sequence = useRef(1)
  const highest = useRef(
    Math.max(
      ...(inventory ? INVENTORY_LINES : LINES).map((line) =>
        Number(line.id.slice(2))
      )
    )
  )
  const [marks, setMarks] = useState<Record<string, DataGridRowStatus>>({})
  const latestMarks = useRef(marks)

  const commit = useCallback((next: Snapshot) => {
    latest.current = next
    setSnapshot(next)
  }, [])

  const mark = useCallback(
    (ids: string[], status: DataGridRowStatus | undefined) => {
      const next = { ...latestMarks.current }
      for (const id of ids) {
        if (status) next[id] = status
        else delete next[id]
      }
      latestMarks.current = next
      setMarks(next)
    },
    []
  )

  const changesOf = useCallback(
    (notes: Note[]): Change[] =>
      notes.map((note) => ({
        ...note,
        id: `chg_new_${sequence.current++}`,
        day: TODAY,
        by: CURRENT_USER,
      })),
    []
  )

  const writeLine = useCallback<BudgetStore["writeLine"]>(
    (line, note, reserveShift = 0) => {
      const before = latest.current.lines.find((item) => item.id === line.id)
      const previousMark = latestMarks.current[line.id]
      const added = changesOf([{ ...note, lineId: line.id }])
      commit({
        lines: latest.current.lines.map((item) =>
          item.id === line.id ? line : item
        ),
        reserve: latest.current.reserve + reserveShift,
        changes: [...latest.current.changes, ...added],
      })
      if (previousMark !== "new") mark([line.id], "dirty")
      const addedIds = new Set(added.map((change) => change.id))
      return {
        undo: () => {
          commit({
            lines: latest.current.lines.map((item) =>
              item.id === line.id && before ? before : item
            ),
            reserve: latest.current.reserve - reserveShift,
            changes: latest.current.changes.filter(
              (change) => !addedIds.has(change.id)
            ),
          })
          mark([line.id], previousMark)
        },
      }
    },
    [changesOf, commit, mark]
  )

  const createLine = useCallback<BudgetStore["createLine"]>(
    (draft) => {
      // Never reused, so an undone delete cannot meet its own id again.
      const id = `L-${++highest.current}`
      const blank: Line = {
        id,
        name: "",
        workstream: draft.workstream,
        vendorId: draft.vendorId,
        ownerId: null,
        status: "notStarted",
        start: TODAY,
        end: TODAY,
        plan: { hours: 0, rate: 0, qty: 0, unit: "mo", price: 0, fixed: 0 },
        actual: ZERO,
        left: ZERO,
      }
      const line = applyDraft(blank, draft)
      const added = changesOf([
        { lineId: id, kind: "added", note: "Added to the budget" },
      ])
      commit({
        ...latest.current,
        lines: [...latest.current.lines, line],
        changes: [...latest.current.changes, ...added],
      })
      mark([id], "new")
      return {
        line,
        undo: () => {
          commit({
            ...latest.current,
            lines: latest.current.lines.filter((item) => item.id !== id),
            changes: latest.current.changes.filter(
              (change) => change.lineId !== id
            ),
          })
          mark([id], undefined)
        },
      }
    },
    [changesOf, commit, mark]
  )

  const updateLine = useCallback<BudgetStore["updateLine"]>(
    (id, draft) => {
      const current = latest.current.lines.find((item) => item.id === id)
      if (!current) throw new Error(`No line ${id}`)
      const line = applyDraft(current, draft)
      const from = budgetOf(current)
      const to = budgetOf(line)
      const { undo } = writeLine(line, {
        kind: "edited",
        note: from === to ? "Details edited" : "Plan changed",
        detail:
          from === to
            ? undefined
            : `Budget ${formatMoney(from)} to ${formatMoney(to)}`,
      })
      return { line, undo }
    },
    [writeLine]
  )

  const removeLines = useCallback<BudgetStore["removeLines"]>(
    (ids) => {
      const gone = new Set(ids)
      const before = latest.current
      const previousMarks = { ...latestMarks.current }
      const removed = before.lines.filter((line) => gone.has(line.id))
      commit({
        ...before,
        lines: before.lines.filter((line) => !gone.has(line.id)),
      })
      mark(ids, undefined)
      return {
        removed,
        undo: () => {
          // Back in their old places, among whatever changed since.
          const order = new Map(before.lines.map((line, i) => [line.id, i]))
          commit({
            ...latest.current,
            lines: [...latest.current.lines, ...removed].sort(
              (a, b) =>
                (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity)
            ),
          })
          for (const id of ids) mark([id], previousMarks[id])
        },
      }
    },
    [commit, mark]
  )

  // 真数据异步到达时整体替换种子；没有 sourceLines 时保持 stub / 财务 demo。
  useEffect(() => {
    if (!inventory || !sourceLines || sourceLines.length === 0) return
    latest.current = { lines: sourceLines, reserve: RESERVE, changes: CHANGES }
    setSnapshot(latest.current)
    setMarks({})
  }, [inventory, sourceLines])

  const replaceAll = useCallback<BudgetStore["replaceAll"]>(
    (lines) => {
      latest.current = { lines, reserve: RESERVE, changes: CHANGES }
      setSnapshot(latest.current)
      setMarks({})
    },
    []
  )

  const lineById = useMemo(
    () => new Map(snapshot.lines.map((line) => [line.id, line])),
    [snapshot.lines]
  )

  return {
    lines: snapshot.lines,
    reserve: snapshot.reserve,
    changes: snapshot.changes,
    lineById,
    marks,
    writeLine,
    createLine,
    updateLine,
    removeLines,
    replaceAll,
  }
}
