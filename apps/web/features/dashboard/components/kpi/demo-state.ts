import { useSyncExternalStore } from "react"

// From ReUI solution-bookings-4: inert in a host app unless the root is
// stamped for a capture.
const subscribe = () => () => {}

/** ?demo=frozen stamps the root, so charts draw their final frame at once. */
export function useFrozenDemo() {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.demo === "frozen",
    () => false
  )
}
