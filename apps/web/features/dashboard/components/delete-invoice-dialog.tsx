import { useRef } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

import { type OrderRecord } from "./data"
import { formatCurrency } from "./value-faces"
import { Trash2Icon } from "lucide-react"

/** The invoice sheet's Delete confirm. A confirm closes the sheet as well, so
 *  the dialog leaves focus to the sheet; Cancel hands it back to Delete. */
export function DeleteInvoiceDialog({
  order,
  open,
  onOpenChange,
  onConfirm,
}: {
  order: OrderRecord
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}) {
  const confirmedRef = useRef(false)

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (next) confirmedRef.current = false
        onOpenChange(next)
      }}
    >
      <AlertDialogContent finalFocus={() => !confirmedRef.current}>
        <AlertDialogHeader>
          {/* The sign-out dialog's raised tile, its glyph in the destructive tone. */}
          <AlertDialogMedia className="border-2 border-background shadow-[0_1px_3px_0_rgba(0,0,0,0.14)] dark:border [&_svg]:text-destructive">
            <Trash2Icon aria-hidden="true" />
          </AlertDialogMedia>
          <AlertDialogTitle>Delete {order.id}?</AlertDialogTitle>
          <AlertDialogDescription>
            The {formatCurrency(order.amount)} invoice for {order.customer}{" "}
            leaves the queue and its exports. You can undo this from the notice
            that follows.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="default">Cancel</AlertDialogCancel>
          <AlertDialogAction
            size="default"
            variant="destructive"
            onClick={() => {
              confirmedRef.current = true
              onConfirm()
            }}
          >
            Delete Invoice
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
