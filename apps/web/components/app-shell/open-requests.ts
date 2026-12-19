import { useEffect, useSyncExternalStore } from "react"

/**
 * A record a header control asked a page to open: the notification feed's
 * Review, or a notification that names a record. The control navigates to
 * the page and leaves the request here; the page opens it once it is
 * mounted, or at once if it already is. A request is opened once, and one
 * older than a few seconds is dropped, so a page visited much later never
 * opens something nobody asked for just then.
 */
export type OpenRequestKind = "pnl-line" | "entry" | "invoice"

type OpenRequest = { kind: OpenRequestKind; id: string; at: number }

const STALE_MS = 10_000

let pending: OpenRequest | null = null
const listeners = new Set<() => void>()

const emit = () => {
  for (const listener of listeners) listener()
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const read = () => pending
const none = () => null

export function requestOpen(kind: OpenRequestKind, id: string) {
  pending = { kind, id, at: Date.now() }
  emit()
}

/** Opens the records of `kind` asked for; `open` gets the record's id. */
export function useOpenRequest(
  kind: OpenRequestKind,
  open: (id: string) => void
) {
  const request = useSyncExternalStore(subscribe, read, none)
  useEffect(() => {
    if (!request || request.kind !== kind) return
    pending = null
    emit()
    if (Date.now() - request.at <= STALE_MS) open(request.id)
  }, [request, kind, open])
}
