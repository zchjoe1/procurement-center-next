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

import { plural } from "./format"

/** Centred by layout, not the stock -50% translate, so 1px lines stay crisp. */
const CRISP_CENTER = "inset-0 m-auto h-fit translate-x-0 translate-y-0"

/** One confirm for a row, the sheet and the selection bar. */
export interface PendingDelete {
  ids: string[]
  /** The store name for one row; the count speaks for a batch. */
  name: string | null
  origin: HTMLElement | null
}

export function DeleteDialog({
  open,
  onOpenChange,
  pending,
  onConfirm,
  fallbackFocus,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Kept while the dialog closes, so the exit keeps its copy. */
  pending: PendingDelete | null
  onConfirm: () => void
  /** Takes focus when the delete took the origin with it. */
  fallbackFocus: () => HTMLElement | null
}) {
  const count = pending?.ids.length ?? 0
  const noun = count === 1 ? "Store" : "Stores"
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        size="sm"
        className={CRISP_CENTER}
        finalFocus={() =>
          (pending?.origin?.isConnected ? pending.origin : fallbackFocus()) ??
          true
        }
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {noun}?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="text-foreground font-medium tabular-nums">
              {pending?.name ?? plural(count, "store")}
            </span>{" "}
            {count === 1 ? "and its" : "and their"} sales history leave the KPI
            board and every market total. You can undo it straight after.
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