import { useSyncExternalStore } from "react"

import { inRange } from "./audit-query"
import { EVENTS, type AuditEvent, type TimeRange } from "./data"

// The bridge from the log to its range toggle and Export in the app header.
// They render in the header's actions slot (app/(app)/@actions), beside the
// page rather than inside it, so they cannot take the log's state as props:
// AuditLog publishes it and the header reads it, as the Dashboard's Export
// does (features/dashboard/components/export-action.ts).

export type RangeControls = {
  /** The pressed range: answers a click at once. */
  range: TimeRange
  /** The range the log shows once its wait is over; Export saves this one. */
  appliedRange: TimeRange
  onRangeChange: (range: TimeRange) => void
  filtered: AuditEvent[]
  selected: AuditEvent[]
}

/** The log as it opens: its week, unfiltered, nothing selected. The header
 *  draws this on the server and until the log mounts, so it hydrates on the
 *  same figures and nothing changes when the log takes over. */
const OPENING: RangeControls = {
  range: "7d",
  appliedRange: "7d",
  onRangeChange: () => {},
  filtered: inRange(EVENTS, "7d"),
  selected: [],
}

let current: RangeControls | null = null
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Called by the log when its range, rows or selection change; null on unmount. */
export function publishRangeControls(controls: RangeControls | null) {
  current = controls
  for (const listener of listeners) listener()
}

export function useRangeControls() {
  return useSyncExternalStore(
    subscribe,
    () => current ?? OPENING,
    () => OPENING
  )
}
