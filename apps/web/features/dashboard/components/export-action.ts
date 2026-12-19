import { useSyncExternalStore } from "react"

// The bridge from the dashboard to its Export button in the app header. The
// button renders in the header's actions slot (app/(app)/@actions), beside the
// page rather than inside it, so it cannot take the queue's view as props:
// RevenueDashboard publishes what Export would save and whether there is
// anything to save, and the button reads it.

type ExportAction = {
  /** True when the queue's current view holds no invoices. */
  disabled: boolean
  /** Saves the queue's current view as a CSV. */
  run: () => void
}

let current: ExportAction | null = null
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Called by the dashboard on mount and when its view changes; null on unmount. */
export function publishExportAction(action: ExportAction | null) {
  current = action
  for (const listener of listeners) listener()
}

/**
 * The dashboard's current Export, or null before it has mounted and on the
 * server. Null reads as enabled: the seed view always has invoices, so the
 * button does not dim and brighten again as the page hydrates.
 */
export function useExportAction() {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null
  )
}
