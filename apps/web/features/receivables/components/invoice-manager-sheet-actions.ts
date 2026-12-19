import { type PaymentDraft } from "./action-popovers"
import { type InvoiceValues } from "./invoice-form"

import { METHOD_LABELS, TODAY, type Invoice } from "./data"
import { formatDay, formatMoney } from "./format"
import {
  logCall,
  recordPayment,
  resolveDispute,
  sendDraft,
  setAutoRemind,
  type CallOutcome,
} from "./invoice-actions"
import {
  balanceOf,
  contactOf,
  customerOf,
  dueOf,
  labelOf,
} from "./invoice-math"
import { type SheetActions } from "./invoice-sheet"
import { invoiceFrom, notify } from "./invoice-manager-shared"
import type { useManagerCore } from "./invoice-manager-core"
import type { useManagerDialogs } from "./invoice-manager-dialogs"
import type { useManagerRowActions } from "./invoice-manager-row-actions"

type Core = ReturnType<typeof useManagerCore>
type Dialogs = ReturnType<typeof useManagerDialogs>
type RowActions = ReturnType<typeof useManagerRowActions>

export function useManagerSheetActions(
  core: Core,
  dialogs: Dialogs,
  rowActions: RowActions
) {
  const { store, overlays, setRevealId } = core
  const {
    find,
    write,
    closeThen,
    requestVoid,
    requestWriteOff,
    requestCollections,
    requestDelete,
  } = dialogs
  const { sendReminderTo, resendTo, sendDraftNow, duplicate, exportOne } =
    rowActions
  const save = (id: string, values: InvoiceValues, send: boolean) => {
    const existing = find(id)
    if (!existing) return
    const number =
      send && existing.number === null ? store.takeNumber() : existing.number
    const { changed, undo } = store.update([existing.id], (current) => {
      const edited: Invoice = {
        ...invoiceFrom(values, current),
        id: current.id,
        notes:
          current.state === "draft"
            ? current.notes
            : [
                ...current.notes,
                { day: TODAY, kind: "edited", text: "Invoice details edited." },
              ],
      }
      return send && number !== null ? sendDraft(edited, number) : edited
    })
    const after = changed[0]
    if (!after) return
    setRevealId(after.id)
    overlays.set({ sheetOpen: false })
    notify(
      send
        ? "Invoice sent"
        : existing.state === "draft"
          ? "Draft saved"
          : "Invoice updated",
      send
        ? `${labelOf(after)} to ${contactOf(after).name}, due ${formatDay(dueOf(after))}.`
        : `${labelOf(after)}, ${formatMoney(after.amount, after.currency)}.`,
      undo
    )
  }

  // New Invoice: the blank form makes a draft, sent at once when asked, under
  // one Undo that takes it out again. The sheet closes and the grid shows the
  // new row's status and page, as the block's save does.
  const createInvoice = (values: InvoiceValues, send: boolean) => {
    const { invoice: created, undo } = store.create(invoiceFrom(values))
    const after = send
      ? (store.update([created.id], (current) =>
          sendDraft(current, store.takeNumber())
        ).changed[0] ?? created)
      : created
    setRevealId(after.id)
    overlays.set({ sheetOpen: false })
    notify(
      send ? "Invoice sent" : "Draft created",
      send
        ? `${labelOf(after)} to ${contactOf(after).name}, due ${formatDay(dueOf(after))}.`
        : `${after.description} for ${customerOf(after).name}, ${formatMoney(after.amount, after.currency)}.`,
      undo
    )
  }

  const recordPaymentOn = (id: string, draft: PaymentDraft) => {
    const before = find(id)
    if (!before) return
    const paymentId = `pay-${id}-${before.payments.length + 1}`
    const { changed, undo } = store.update([id], (current) =>
      recordPayment(current, { id: paymentId, ...draft })
    )
    const after = changed[0]
    if (!after) return
    const left = balanceOf(after)
    notify(
      "Payment recorded",
      `${formatMoney(draft.amount, after.currency)} by ${METHOD_LABELS[draft.method].toLowerCase()}. ${
        left === 0
          ? `${labelOf(after)} is paid in full.`
          : `${formatMoney(left, after.currency)} left.`
      }`,
      undo
    )
  }

  const logCallOn = (
    id: string,
    outcome: CallOutcome,
    details: { day?: string; note?: string }
  ) =>
    write(
      id,
      (invoice) => logCall(invoice, outcome, details),
      outcome === "promised"
        ? "Promise logged"
        : outcome === "disputed"
          ? "Dispute logged"
          : "Call logged",
      (_, after) => after.notes[after.notes.length - 1]?.text ?? labelOf(after)
    )

  const resolveOn = (id: string, credit: number, note: string) =>
    write(
      id,
      (invoice) => resolveDispute(invoice, credit, note),
      "Dispute settled",
      (before) =>
        credit > 0
          ? `${formatMoney(credit, before.currency)} credited; reminders resume on the rest.`
          : `The amount stands and reminders resume.`
    )

  const sheetActions: SheetActions = {
    onOpenInvoice: (id) => overlays.set({ sheetState: { mode: "view", id } }),
    onEdit: (id, from) =>
      overlays.set({ sheetState: { mode: "edit", id, from } }),
    onBackToView: (id) => overlays.set({ sheetState: { mode: "view", id } }),
    onSave: save,
    onCreate: createInvoice,
    onRecordPayment: (...args) => closeThen(() => recordPaymentOn(...args)),
    onLogCall: (...args) => closeThen(() => logCallOn(...args)),
    onResolve: (...args) => closeThen(() => resolveOn(...args)),
    onSendReminder: (...args) => closeThen(() => sendReminderTo(...args)),
    onResend: (...args) => closeThen(() => resendTo(...args)),
    // The switch is its own undo, and the open sheet keeps the toast's out of reach.
    onSetAutoRemind: (id, on) => {
      const { changed } = store.update([id], (invoice) =>
        setAutoRemind(invoice, on)
      )
      if (changed[0])
        notify(
          on ? "Reminders resumed" : "Reminders paused",
          `${labelOf(changed[0])}: ${on ? "automatic reminders are back on" : "no automatic reminders"}.`
        )
    },
    onSendDraft: (...args) => closeThen(() => sendDraftNow(...args)),
    onDuplicate: (...args) => closeThen(() => duplicate(...args)),
    onExport: exportOne,
    onCollections: requestCollections,
    onVoid: requestVoid,
    onWriteOff: requestWriteOff,
    onDelete: requestDelete,
  }

  return { save, createInvoice, recordPaymentOn, logCallOn, resolveOn, sheetActions }
}
