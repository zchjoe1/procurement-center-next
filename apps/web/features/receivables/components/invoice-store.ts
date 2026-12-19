import { useCallback, useMemo, useRef, useState } from "react"
import { type DataGridRowStatus } from "@/components/reui/data-grid/data-grid"

import { ALL_INVOICES, NEXT_NUMBER, type Invoice } from "./data"

interface InvoiceStore {
  invoices: Invoice[]
  byId: Map<string, Invoice>
  /** This session's writes, tinted in the grid. */
  marks: Record<string, DataGridRowStatus>
  /** Rewrites the given invoices; `change` returns null to leave one as is. */
  update: (
    ids: string[],
    change: (invoice: Invoice) => Invoice | null
  ) => { changed: Invoice[]; undo: () => void }
  create: (invoice: Omit<Invoice, "id">) => {
    invoice: Invoice
    undo: () => void
  }
  remove: (ids: string[]) => { removed: Invoice[]; undo: () => void }
  /** Takes the next invoice number; a number once given is never reused. */
  takeNumber: () => number
}

export function useInvoiceStore(): InvoiceStore {
  const [invoices, setInvoices] = useState<Invoice[]>(ALL_INVOICES)
  // Writes chain within one handler, so each reads the newest rows.
  const latest = useRef(invoices)
  const [marks, setMarks] = useState<Record<string, DataGridRowStatus>>({})
  const latestMarks = useRef(marks)
  const nextNumber = useRef(NEXT_NUMBER)
  const nextId = useRef(1)

  const commit = useCallback((next: Invoice[]) => {
    latest.current = next
    setInvoices(next)
  }, [])

  const setMarksTo = useCallback((next: Record<string, DataGridRowStatus>) => {
    latestMarks.current = next
    setMarks(next)
  }, [])

  const update = useCallback<InvoiceStore["update"]>(
    (ids, change) => {
      const wanted = new Set(ids)
      const before: Invoice[] = []
      const after = new Map<string, Invoice>()
      for (const invoice of latest.current) {
        if (!wanted.has(invoice.id)) continue
        const next = change(invoice)
        if (!next) continue
        before.push(invoice)
        after.set(invoice.id, next)
      }
      if (before.length === 0) return { changed: [], undo: () => {} }
      const previousMarks = latestMarks.current
      commit(latest.current.map((row) => after.get(row.id) ?? row))
      const marked = { ...previousMarks }
      // A row made this session stays "new" through its edits.
      for (const id of after.keys())
        if (marked[id] !== "new") marked[id] = "dirty"
      setMarksTo(marked)
      return {
        changed: [...after.values()],
        undo: () => {
          const back = new Map(before.map((row) => [row.id, row]))
          commit(latest.current.map((row) => back.get(row.id) ?? row))
          const restored = { ...latestMarks.current }
          for (const row of before) {
            if (previousMarks[row.id]) restored[row.id] = previousMarks[row.id]
            else delete restored[row.id]
          }
          setMarksTo(restored)
        },
      }
    },
    [commit, setMarksTo]
  )

  const create = useCallback<InvoiceStore["create"]>(
    (draft) => {
      const invoice: Invoice = { ...draft, id: `new-${nextId.current}` }
      nextId.current += 1
      commit([invoice, ...latest.current])
      setMarksTo({ ...latestMarks.current, [invoice.id]: "new" })
      return {
        invoice,
        undo: () => {
          commit(latest.current.filter((row) => row.id !== invoice.id))
          const restored = { ...latestMarks.current }
          delete restored[invoice.id]
          setMarksTo(restored)
        },
      }
    },
    [commit, setMarksTo]
  )

  const remove = useCallback<InvoiceStore["remove"]>(
    (ids) => {
      const wanted = new Set(ids)
      const removed = latest.current
        .map((row, index) => ({ row, index }))
        .filter(({ row }) => wanted.has(row.id))
      commit(latest.current.filter((row) => !wanted.has(row.id)))
      return {
        removed: removed.map(({ row }) => row),
        // Back at their old places, earliest first so the indexes hold.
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

  const takeNumber = useCallback(() => {
    const number = nextNumber.current
    nextNumber.current += 1
    return number
  }, [])

  const byId = useMemo(
    () => new Map(invoices.map((invoice) => [invoice.id, invoice])),
    [invoices]
  )

  return { invoices, byId, marks, update, create, remove, takeNumber }
}
