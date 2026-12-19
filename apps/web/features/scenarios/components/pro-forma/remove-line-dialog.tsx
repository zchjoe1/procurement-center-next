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

/** Centred by layout, not the stock -50% translate, so 1px lines stay crisp. */
const CRISP_CENTER = "inset-0 m-auto h-fit translate-x-0 translate-y-0"

/**
 * The block's Remove Line confirm, asked from a row's menu and from the line
 * sheet's view. `label` is kept while the dialog closes, so its copy holds.
 */
export function RemoveLineDialog({
  label,
  open,
  onOpenChange,
  onConfirm,
  finalFocus,
}: {
  label: string | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  finalFocus: () => HTMLElement | boolean
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        size="sm"
        className={CRISP_CENTER}
        finalFocus={finalFocus}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Remove Line?</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium text-foreground">{label}</span> leaves
            every year and its section total. You can undo it straight after.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            Remove Line
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
