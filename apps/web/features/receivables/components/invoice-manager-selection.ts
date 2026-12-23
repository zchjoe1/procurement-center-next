import { useEffect } from "react"

import { OWNERS, type OwnerId } from "./data"
import { plural } from "./format"
import { assignOwner, sendReminder, setAutoRemind } from "./invoice-actions"
import { downloadInvoicesCsv } from "./invoice-export"
import { isOpen, STEP_OFFSETS } from "./invoice-math"
import { invoicesLabel, notify } from "./invoice-manager-shared"
import type { useManagerCore } from "./invoice-manager-core"

type Core = ReturnType<typeof useManagerCore>

export function useManagerSelection(core: Core) {
  const {
    store,
    rowSelection,
    steps,
    searchRef,
    setRowSelection,
    ordered,
    restoreFocusRef,
  } = core
  // ── Selection ──

  // Selection spans pages, so the bar reads the picked ids, not the page.
  const selected = Object.keys(rowSelection).flatMap((id) => {
    const invoice = store.byId.get(id)
    return rowSelection[id] && invoice ? [invoice] : []
  })
  const hasSelection = selected.length > 0
  const remindable = selected.filter(
    (invoice) =>
      isOpen(invoice) &&
      invoice.state === "open" &&
      !invoice.dispute &&
      // A promise holds the reminders until its day.
      steps.get(invoice.id)?.action !== "wait" &&
      invoice.reminders.length < STEP_OFFSETS.length
  )
  const openSelected = selected.filter(
    (invoice) => isOpen(invoice) && invoice.state === "open"
  )
  const allPaused =
    openSelected.length > 0 &&
    openSelected.every((invoice) => !invoice.autoRemind)

  useEffect(() => {
    if (hasSelection || !restoreFocusRef.current) return
    restoreFocusRef.current = false
    searchRef.current?.focus()
  }, [hasSelection, restoreFocusRef, searchRef])

  const afterBulk = () => {
    restoreFocusRef.current = true
    setRowSelection({})
  }

  const remindSelected = () => {
    const ids = remindable.map((invoice) => invoice.id)
    const { changed, undo } = store.update(ids, sendReminder)
    const skipped = selected.length - changed.length
    afterBulk()
    notify(
      changed.length > 0
        ? `${plural(changed.length, "reminder")} sent`
        : "No reminders sent",
      skipped > 0
        ? `${skipped} skipped: drafts, closed, disputed, promised or with every reminder out.`
        : "Each went to the invoice's billing contact.",
      changed.length > 0 ? undo : undefined
    )
  }

  const assignSelected = (ownerId: OwnerId) => {
    const { changed, undo } = store.update(
      selected.map((invoice) => invoice.id),
      (invoice) => assignOwner(invoice, ownerId)
    )
    afterBulk()
    notify(
      changed.length > 0
        ? `${invoicesLabel(changed.length)} assigned`
        : "Owner unchanged",
      changed.length > 0
        ? `${OWNERS[ownerId].name} owns ${changed.length === 1 ? "it" : "them"} now.`
        : `${OWNERS[ownerId].name} already owned ${selected.length === 1 ? "it" : "them"}.`,
      changed.length > 0 ? undo : undefined
    )
  }

  const togglePauseSelected = () => {
    const on = allPaused
    const { changed, undo } = store.update(
      openSelected.map((invoice) => invoice.id),
      (invoice) => setAutoRemind(invoice, on)
    )
    afterBulk()
    notify(
      on ? "Reminders resumed" : "Reminders paused",
      `${invoicesLabel(changed.length)} ${changed.length === 1 ? "gets" : "get"} ${on ? "reminders again" : "no automatic reminders"}.`,
      changed.length > 0 ? undo : undefined
    )
  }

  const exportSelected = () => {
    downloadInvoicesCsv(selected, store.invoices)
    afterBulk()
    notify(
      "Invoices exported",
      `${invoicesLabel(selected.length)} saved as CSV.`
    )
  }

  const exportShown = () => {
    if (ordered.length === 0) return
    downloadInvoicesCsv(ordered, store.invoices)
    notify(
      "Invoices exported",
      `${invoicesLabel(ordered.length)} in view saved as CSV.`
    )
  }


  return {
    selected,
    hasSelection,
    remindable,
    allPaused,
    afterBulk,
    remindSelected,
    assignSelected,
    togglePauseSelected,
    exportSelected,
    exportShown,
  }
}
