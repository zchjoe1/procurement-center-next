import { useRef } from "react"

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

import {
  EDGE_NAME,
  PAYEE_LIST_CONFIG,
  payeeName,
  type PayeeId,
  type PayeeListId,
} from "./data"
import { protectionSwitchId } from "./protections-frame"

/** Centred by layout, not the stock -50% translate: an odd height lands that on
 *  a half pixel and smears every 1px separator across two rows. */
export const CRISP_CENTER = "inset-0 m-auto h-fit translate-x-0 translate-y-0"

/** One confirm for rules, list entries and attack mode. Cancel refocuses
 *  `origin`; a confirmed removal the survivor named by `afterId`. */
export type PendingConfirm =
  | {
      kind: "deleteRules"
      ids: string[]
      names: string[]
      origin: HTMLElement | null
      afterId: string | null
    }
  | {
      kind: "removeEntry"
      id: string
      payee: PayeeId
      list: PayeeListId
      origin: HTMLElement | null
      afterId: string | null
    }
  | { kind: "attackMode"; origin: null; afterId: null }

function copyOf(pending: PendingConfirm | null) {
  if (pending?.kind === "deleteRules") {
    const many = pending.ids.length > 1
    return {
      title: many ? `Delete ${pending.ids.length} Rules?` : "Delete Rule?",
      subject: many ? `${pending.ids.length} rules` : pending.names[0],
      rest: many
        ? " stop judging traffic at once. Their match history stays in the log."
        : " stops judging traffic at once. Its match history stays in the log.",
      action: many ? "Delete Rules" : "Delete Rule",
      destructive: true,
    }
  }
  if (pending?.kind === "removeEntry") {
    const list = PAYEE_LIST_CONFIG[pending.list].label.toLowerCase()
    return {
      title: "Remove Entry?",
      subject: payeeName(pending.payee),
      rest:
        pending.list === "blocklist"
          ? ` leaves the ${list}, and payments to it meet the rules again.`
          : ` leaves the ${list}, and payments to it stop skipping the rules.`,
      action: "Remove Entry",
      destructive: true,
    }
  }
  return {
    title: "Turn On Lockdown?",
    subject: "Every action",
    rest: ` on the ${EDGE_NAME.toLowerCase()} is held for approval until you turn it off. Trusted payees and allow rules still pass.`,
    action: "Turn On",
    destructive: false,
  }
}

export function ConfirmDialog({
  pending,
  open,
  onOpenChange,
  onConfirm,
}: {
  /** Kept while the dialog closes, so the exit animation keeps its copy. */
  pending: PendingConfirm | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}) {
  const copy = copyOf(pending)
  const confirmedRef = useRef(false)

  function closeTarget() {
    const confirmed = confirmedRef.current
    confirmedRef.current = false
    if (pending?.kind === "attackMode") {
      return document.getElementById(protectionSwitchId("attackMode"))
    }
    const after =
      confirmed && pending?.afterId
        ? document.getElementById(pending.afterId)
        : null
    const candidates = [after, pending?.origin]
    return candidates.find((node) => node?.isConnected) ?? null
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        size="sm"
        className={CRISP_CENTER}
        finalFocus={() => closeTarget() ?? true}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title}</AlertDialogTitle>
          <AlertDialogDescription>
            <span className="font-medium text-foreground">{copy.subject}</span>
            {copy.rest}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={copy.destructive ? "destructive" : "default"}
            onClick={() => {
              confirmedRef.current = true
              onConfirm()
            }}
          >
            {copy.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
