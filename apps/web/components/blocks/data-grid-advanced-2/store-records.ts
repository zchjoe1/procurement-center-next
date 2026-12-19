/**
 * The store rows and their CRUD. Every write returns a targeted undo that
 * restores only the records it touched, so a later edit is never clobbered.
 * Callbacks keep one identity for the session, so row actions stay stable.
 */
import { useCallback, useRef, useState } from "react"
import { type DataGridRowStatus } from "@/components/reui/data-grid/data-grid"

import {
  applyDraft,
  REPORT_DATE,
  storeFromDraft,
  STORES,
  type Store,
  type StoreDraft,
  type StoreStatus,
} from "./data"

export interface StoreRecords {
  rows: Store[]
  /** This session's writes, tinted in the grid: new rows and edited rows. */
  marks: Record<string, DataGridRowStatus>
  create: (draft: StoreDraft) => { store: Store; undo: () => void }
  update: (
    id: string,
    draft: StoreDraft
  ) => { store: Store; undo: () => void } | null
  setStatus: (
    ids: string[],
    status: StoreStatus
  ) => { changed: Store[]; undo: () => void }
  remove: (ids: string[]) => { removed: Store[]; undo: () => void }
}

export function useStoreRecords(): StoreRecords {
  const [rows, setRows] = useState<Store[]>(STORES)
  // Writes chain within one handler, so each reads the newest rows, not render's.
  const latest = useRef(rows)
  const nextIndex = useRef(STORES.length)
  const [marks, setMarks] = useState<Record<string, DataGridRowStatus>>({})
  const latestMarks = useRef(marks)

  const mark = useCallback(
    (id: string, status: DataGridRowStatus | undefined) => {
      const next = { ...latestMarks.current }
      if (status) next[id] = status
      else delete next[id]
      latestMarks.current = next
      setMarks(next)
    },
    []
  )

  const commit = useCallback((next: Store[]) => {
    latest.current = next
    setRows(next)
  }, [])

  const replaceWhere = useCallback(
    (byId: Map<string, Store>) =>
      commit(latest.current.map((row) => byId.get(row.id) ?? row)),
    [commit]
  )

  const create = useCallback<StoreRecords["create"]>(
    (draft) => {
      const store = storeFromDraft(draft, nextIndex.current)
      nextIndex.current += 1
      commit([store, ...latest.current])
      mark(store.id, "new")
      return {
        store,
        undo: () => {
          commit(latest.current.filter((row) => row.id !== store.id))
          mark(store.id, undefined)
        },
      }
    },
    [commit, mark]
  )

  const update = useCallback<StoreRecords["update"]>(
    (id, draft) => {
      const before = latest.current.find((row) => row.id === id)
      if (!before) return null
      const store = applyDraft(before, draft)
      const previousMark = latestMarks.current[id]
      replaceWhere(new Map([[id, store]]))
      // A row made this session stays "new" through its edits.
      if (previousMark !== "new") mark(id, "dirty")
      return {
        store,
        undo: () => {
          replaceWhere(new Map([[id, before]]))
          mark(id, previousMark)
        },
      }
    },
    [replaceWhere, mark]
  )

  const setStatus = useCallback<StoreRecords["setStatus"]>(
    (ids, status) => {
      const wanted = new Set(ids)
      const before = latest.current.filter(
        (row) => wanted.has(row.id) && row.status !== status
      )
      replaceWhere(
        new Map(
          before.map((row) => [
            row.id,
            // Opening a store dates it today; a refit keeps its history.
            {
              ...row,
              status,
              opened:
                status === "Trading" ? (row.opened ?? REPORT_DATE) : row.opened,
            },
          ])
        )
      )
      return {
        changed: before,
        undo: () => replaceWhere(new Map(before.map((row) => [row.id, row]))),
      }
    },
    [replaceWhere]
  )

  const remove = useCallback<StoreRecords["remove"]>(
    (ids) => {
      const wanted = new Set(ids)
      const removed = latest.current
        .map((row, index) => ({ row, index }))
        .filter(({ row }) => wanted.has(row.id))
      commit(latest.current.filter((row) => !wanted.has(row.id)))
      return {
        removed: removed.map(({ row }) => row),
        // Back at their old positions, earliest first so indexes stay true.
        undo: () => {
          const next = [...latest.current]
          for (const { row, index } of removed)
            next.splice(Math.min(index, next.length), 0, row)
          commit(next)
        },
      }
    },
    [commit]
  )

  return { rows, marks, create, update, setStatus, remove }
}