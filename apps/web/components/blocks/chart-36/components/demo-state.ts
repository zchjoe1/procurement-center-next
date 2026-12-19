import { useSyncExternalStore } from "react"

// Demo state switch: ?demo-state=<name> opens a designed state; inert in a host app.
const subscribe = () => () => {}

export function useDemoState<T extends string>(states: readonly T[]): T | null {
  return useSyncExternalStore(
    subscribe,
    () => {
      const value = new URLSearchParams(window.location.search).get(
        "demo-state"
      )
      return states.find((state) => state === value) ?? null
    },
    () => null
  )
}

/** Follows the preview's frozen flag, so a frozen demo draws at rest. */
function subscribeDemo(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-demo"],
  })
  return () => observer.disconnect()
}

export function useFrozenDemo() {
  return useSyncExternalStore(
    subscribeDemo,
    () => document.documentElement.dataset.demo === "frozen",
    () => false
  )
}
