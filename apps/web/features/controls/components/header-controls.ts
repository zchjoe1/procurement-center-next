import { useSyncExternalStore } from "react"

// The bridge from the console to its two buttons in the app header. They
// render in the header's actions slot (app/(app)/@actions), beside the page
// rather than inside it, so they cannot take the console's openers as
// props: Firewall publishes them and the header reads them, as
// Transactions' range toggle does
// (features/transactions/components/range-controls.ts).

export type HeaderControls = {
  onTestRequest: (opener: HTMLElement) => void
  onNewRule: (opener: HTMLElement) => void
}

/** Before the console mounts. The header draws the same two buttons on the
 *  server and until then, so it hydrates on them and nothing changes when
 *  the console takes over; a press in those frames opens nothing. */
const OPENING: HeaderControls = {
  onTestRequest: () => {},
  onNewRule: () => {},
}

let current: HeaderControls | null = null
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Called by the console once it mounts; null on unmount. */
export function publishHeaderControls(controls: HeaderControls | null) {
  current = controls
  for (const listener of listeners) listener()
}

export function useHeaderControls() {
  return useSyncExternalStore(
    subscribe,
    () => current ?? OPENING,
    () => OPENING
  )
}
