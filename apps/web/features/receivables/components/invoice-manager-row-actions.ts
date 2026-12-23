import { useCallback, useMemo } from "react"

import { type InvoiceActions } from "./invoice-cells"
import { OWNERS, TODAY, type OwnerId } from "./data"
import { formatDay, formatMoney } from "./format"
import { assignOwner, resend, sendDraft, sendReminder } from "./invoice-actions"
import { downloadInvoicesCsv } from "./invoice-export"
import {
  contactOf,
  dueOf,
  labelOf,
  nextStepOf,
  stepText,
} from "./invoice-math"
import { invoiceFrom, notify } from "./invoice-manager-shared"
import type { useManagerCore } from "./invoice-manager-core"
import type { useManagerDialogs } from "./invoice-manager-dialogs"

type Core = ReturnType<typeof useManagerCore>
type Dialogs = ReturnType<typeof useManagerDialogs>

export function useManagerRowActions(core: Core, dialogs: Dialogs) {
  const { storeRef, setRevealId, changeOwners } = core
  const { openSheet, write, requestCollections } = dialogs

  // ── Actions ──
  const sendReminderTo = useCallback(
    (id: string) =>
      write(
        id,
        sendReminder,
        "Reminder sent",
        (before) =>
          `${stepText(before.reminders.length)} to ${contactOf(before).name}.`
      ),
    [write]
  )

  const resendTo = useCallback(
    (id: string) =>
      write(
        id,
        resend,
        "Invoice sent again",
        (before) => `${labelOf(before)} to ${contactOf(before).email}.`
      ),
    [write]
  )

  const reassign = useCallback(
    (id: string, ownerId: OwnerId) =>
      write(
        id,
        (invoice) => assignOwner(invoice, ownerId),
        "Owner changed",
        (before) => `${labelOf(before)} is ${OWNERS[ownerId].name}'s now.`
      ),
    [write]
  )

  const duplicate = useCallback((id: string) => {
    const source = storeRef.current.byId.get(id)
    if (!source) return
    const { invoice, undo } = storeRef.current.create(
      invoiceFrom(
        {
          customerId: source.customerId,
          description: source.description,
          amount: source.amount,
          currency: source.currency,
          terms: source.terms,
          issued: TODAY,
          ownerId: source.ownerId,
        },
        undefined
      )
    )
    setRevealId(invoice.id)
    notify(
      "Draft created",
      `A copy of ${labelOf(source)}, ${formatMoney(invoice.amount, invoice.currency)}.`,
      undo
    )
  }, [storeRef, setRevealId])

  const exportOne = useCallback(
    (id: string) => {
      const invoice = storeRef.current.byId.get(id)
      if (!invoice) return
      downloadInvoicesCsv([invoice], storeRef.current.invoices)
      notify("Invoice exported", `${labelOf(invoice)} saved as CSV.`)
    },
    [storeRef]
  )

  const sendDraftNow = useCallback(
    (id: string) => {
      const invoice = storeRef.current.byId.get(id)
      if (!invoice || invoice.number !== null) return
      const number = storeRef.current.takeNumber()
      const { changed, undo } = storeRef.current.update([id], (current) =>
        sendDraft(current, number)
      )
      const sent = changed[0]
      if (!sent) return
      setRevealId(id)
      notify(
        "Invoice sent",
        `${labelOf(sent)} to ${contactOf(sent).name}, due ${formatDay(dueOf(sent))}.`,
        undo
      )
    },
    [storeRef, setRevealId]
  )

  const runStep = useCallback(
    (id: string, origin: HTMLElement | null) => {
      const invoice = storeRef.current.byId.get(id)
      if (!invoice) return
      const step = nextStepOf(invoice, storeRef.current.invoices)
      if (step.action === "send") openSheet({ mode: "edit", id }, origin)
      else if (step.action === "resend") resendTo(id)
      else if (step.action === "collections") requestCollections(id, origin)
      else openSheet({ mode: "view", id }, origin)
    },
    [openSheet, resendTo, requestCollections, storeRef]
  )

  // Stable for the session, so the row context never re-renders a cell.
  const rowActions = useMemo<InvoiceActions>(
    () => ({
      openDetails: (id, origin) => openSheet({ mode: "view", id }, origin),
      runStep,
      showOwner: (ownerId) => changeOwners(ownerId ? [ownerId] : []),
      reassign,
    }),
    [openSheet, runStep, changeOwners, reassign]
  )

  return {
    sendReminderTo,
    resendTo,
    reassign,
    duplicate,
    exportOne,
    sendDraftNow,
    runStep,
    rowActions,
  }
}
