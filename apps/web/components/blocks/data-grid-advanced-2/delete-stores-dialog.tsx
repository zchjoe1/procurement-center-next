import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

import { FY_LABEL } from "./data"
import { formatInteger } from "./store-metrics"

/** Centred by layout, not the stock -50% translate: an odd height lands that on
 *  a half pixel and smears every 1px separator across two rows. */
const CRISP_CENTER = "inset-0 m-auto h-fit translate-x-0 translate-y-0"

/** One confirm for a row, the sheet and the selection bar. */
export type PendingDelete = {
  ids: string[]
  /** The store name for one row; the count speaks for a batch. */
  name: string | null
  origin: HTMLElement | null
  /** Read at close: takes focus when the delete took the origin with it. */
  fallback: () => HTMLElement | null
}

function focusTargetOf(pending: PendingDelete | null) {
  if (pending?.origin?.isConnected) return pending.origin
  const fallback = pending?.fallback()
  return fallback?.isConnected ? fallback : null
}

export function DeleteStoresDialog({
  open,
  onOpenChange,
  pending,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Kept while the dialog closes, so the exit animation keeps its copy. */
  pending: PendingDelete | null
  onConfirm: () => void
}) {
  const count = pending?.ids.length ?? 0
  const noun = count === 1 ? "Store" : "Stores"

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        size="sm"
        className={CRISP_CENTER}
        finalFocus={() => focusTargetOf(pending) ?? true}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {noun}?</AlertDialogTitle>
          <AlertDialogDescription>
            {pending?.name ? (
              <span className="text-foreground font-medium">
                {pending.name}
              </span>
            ) : (
              <span className="text-foreground font-medium tabular-nums">
                {formatInteger(count)} stores
              </span>
            )}{" "}
            {count === 1 ? "and its" : "and their"} {FY_LABEL} results leave the
            P&L and every rollup. You can undo it straight after.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            Delete {noun}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}