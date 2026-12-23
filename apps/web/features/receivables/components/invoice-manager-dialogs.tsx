import { useCallback } from "react"
import { useOpenRequest } from "@/components/app-shell/open-requests"

import { type PendingConfirm } from "./confirm-dialog"
import { type Invoice } from "./data"
import { formatMoney } from "./format"
import { handToCollections, voidInvoice, writeOff } from "./invoice-actions"
import { balanceOf, customerOf, labelOf } from "./invoice-math"
import { type SheetState } from "./invoice-sheet"
import { NoBreak, notify } from "./invoice-manager-shared"
import type { useManagerCore } from "./invoice-manager-core"

type Core = ReturnType<typeof useManagerCore>

export function useManagerDialogs(core: Core) {
  const {
    store,
    storeRef,
    overlays,
    originRef,
    steppingAsideRef,
    reopenSheetRef,
    setRowSelection,
  } = core
  // ── Sheet and dialog flows ──

  const openSheet = useCallback(
    (state: SheetState, origin: HTMLElement | null) => {
      if (origin) originRef.current = origin
      overlays.set({ sheetState: state, sheetOpen: true })
    },
    [overlays, originRef]
  )

  // A notification that names an invoice opens its sheet here, as its row
  // does (components/app-shell/open-requests.ts).
  useOpenRequest(
    "invoice",
    useCallback(
      (id: string) => {
        if (store.invoices.some((invoice) => invoice.id === id)) {
          openSheet({ mode: "view", id }, null)
        }
      },
      [store.invoices, openSheet]
    )
  )

  /** A sheet in the way of a dialog steps aside and comes back after. */
  const stepAside = useCallback(() => {
    if (!overlays.get().sheetOpen) return
    steppingAsideRef.current = true
    reopenSheetRef.current = true
    overlays.set({ sheetOpen: false })
  }, [overlays, steppingAsideRef, reopenSheetRef])

  const comeBack = useCallback(() => {
    if (!reopenSheetRef.current) return
    reopenSheetRef.current = false
    overlays.set({ sheetOpen: true })
  }, [overlays, reopenSheetRef])

  const askConfirm = useCallback(
    (pending: PendingConfirm, keepSheet = true) => {
      stepAside()
      if (!keepSheet) reopenSheetRef.current = false
      overlays.set({ pendingConfirm: pending, confirmOpen: true })
    },
    [stepAside, overlays, reopenSheetRef]
  )

  const find = (id: string) => storeRef.current.byId.get(id) ?? null

  const write = useCallback(
    (
      id: string,
      change: (invoice: Invoice) => Invoice | null,
      title: string,
      description: (before: Invoice, after: Invoice) => string
    ) => {
      const before = storeRef.current.byId.get(id)
      if (!before) return
      const { changed, undo } = storeRef.current.update([id], change)
      const after = changed[0]
      if (!after) return
      notify(title, description(before, after), undo)
    },
    [storeRef]
  )

  const requestVoid = useCallback(
    (id: string, origin: HTMLElement | null) => {
      const invoice = storeRef.current.byId.get(id)
      if (!invoice) return
      askConfirm({
        title: `Void ${labelOf(invoice)}?`,
        description: `${customerOf(invoice).name} will owe nothing on it and it leaves the queue. Bill the work again with a new invoice if needed.`,
        confirmLabel: "Void Invoice",
        destructive: true,
        origin,
        onConfirm: () => {
          // Done: the sheet stays shut, so the toast's Undo is in reach.
          reopenSheetRef.current = false
          overlays.set({ confirmOpen: false })
          write(
            id,
            (current) => voidInvoice(current, "Voided from the invoice."),
            "Invoice voided",
            (before) => `${labelOf(before)} owes nothing now.`
          )
        },
      })
    },
    [askConfirm, write, overlays, storeRef, reopenSheetRef]
  )

  const requestWriteOff = useCallback(
    (id: string, origin: HTMLElement | null) => {
      const invoice = storeRef.current.byId.get(id)
      if (!invoice) return
      const balance = formatMoney(balanceOf(invoice), invoice.currency)
      askConfirm({
        title: `Write Off ${balance}?`,
        description: (
          <>
            <NoBreak>{labelOf(invoice)}</NoBreak> closes as bad debt and its
            reminders stop.
          </>
        ),
        confirmLabel: "Write Off",
        destructive: true,
        origin,
        onConfirm: () => {
          // Done: the sheet stays shut, so the toast's Undo is in reach.
          reopenSheetRef.current = false
          overlays.set({ confirmOpen: false })
          write(
            id,
            (current) => writeOff(current, "Written off as uncollectable."),
            "Invoice written off",
            () => `${balance} booked as bad debt.`
          )
        },
      })
    },
    [askConfirm, write, overlays, storeRef, reopenSheetRef]
  )

  const requestCollections = useCallback(
    (id: string, origin: HTMLElement | null) => {
      const invoice = storeRef.current.byId.get(id)
      if (!invoice) return
      const balance = formatMoney(balanceOf(invoice), invoice.currency)
      askConfirm({
        title: "Hand to Collections?",
        description: (
          <>
            The collections agency takes over{" "}
            <NoBreak>{labelOf(invoice)}</NoBreak> and its {balance}. Reminders
            from you stop.
          </>
        ),
        confirmLabel: "Hand to Collections",
        destructive: false,
        origin,
        onConfirm: () => {
          // Done: the sheet stays shut, so the toast's Undo is in reach.
          reopenSheetRef.current = false
          overlays.set({ confirmOpen: false })
          write(
            id,
            handToCollections,
            "Handed to collections",
            (before) => `${labelOf(before)}, ${balance} to collect.`
          )
        },
      })
    },
    [askConfirm, write, overlays, storeRef, reopenSheetRef]
  )

  const requestDelete = useCallback(
    (id: string, origin: HTMLElement | null) => {
      const invoice = storeRef.current.byId.get(id)
      if (!invoice) return
      askConfirm(
        {
          title: "Delete Draft?",
          description: `${invoice.description} for ${customerOf(invoice).name} was never sent. It goes for good once the undo runs out.`,
          confirmLabel: "Delete Draft",
          destructive: true,
          origin,
          onConfirm: () => {
            overlays.set({ confirmOpen: false })
            const { undo } = storeRef.current.remove([id])
            setRowSelection((current) => {
              const next = { ...current }
              delete next[id]
              return next
            })
            notify(
              "Draft deleted",
              `${invoice.description} for ${customerOf(invoice).name}.`,
              undo
            )
          },
        },
        false
      )
    },
    [askConfirm, overlays, storeRef, setRowSelection]
  )

  // A modal sheet keeps clicks from the toast, so a write from it closes it
  // first and its Undo stays in reach.
  const closeThen = (run: () => void) => {
    overlays.set({ sheetOpen: false })
    run()
  }

  return {
    openSheet,
    askConfirm,
    find,
    write,
    requestVoid,
    requestWriteOff,
    requestCollections,
    requestDelete,
    closeThen,
    comeBack,
  }
}
