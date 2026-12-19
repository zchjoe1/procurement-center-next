import { type ReactNode, type RefObject } from "react"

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

/** Centred by layout, not the stock -50% translate: an odd height lands that on
 *  a half pixel and smears every 1px separator across two rows. */
const CRISP_CENTER = "inset-0 m-auto h-fit translate-x-0 translate-y-0"

/** One confirm for deleting one line or several. */
export interface PendingRemoval {
  title: string
  description: ReactNode
  confirmLabel: string
  onConfirm: () => void
  origin: HTMLElement | null
}

export function DeleteDialog({
  open,
  onOpenChange,
  pending,
  fallbackFocus,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Kept while the dialog closes, so the exit animation keeps its copy. */
  pending: PendingRemoval | null
  /** Takes the focus when what opened the dialog went with the line. */
  fallbackFocus: RefObject<HTMLElement | null>
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        size="sm"
        className={CRISP_CENTER}
        finalFocus={() => {
          if (pending?.origin?.isConnected) return pending.origin
          // A deleted line takes its row and its menu with it. Without a
          // target the focus falls to the page's top, so Add Line takes it.
          return fallbackFocus.current ?? true
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{pending?.title}</AlertDialogTitle>
          <AlertDialogDescription>
            {pending?.description} You can undo it straight after.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => pending?.onConfirm()}
          >
            {pending?.confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
