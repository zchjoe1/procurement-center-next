import { useState, useSyncExternalStore, type ReactNode } from "react"

/**
 * State a component owns without rendering from it.
 *
 * `useState` re-renders its owner on every write. Beside a large grid that is
 * the wrong reach for a sheet or a dialog: opening one re-rendered every row
 * and cell, a thousand components, to change nothing in them. This state is
 * written from the same handlers, but a write re-renders only what reads it,
 * a `<Detached>` or a `useDetachedValue`, and the owner's tree stays as it
 * was.
 */
export interface DetachedState<T> {
  /** The value now, for event handlers. Rendering goes through a reader. */
  get: () => T
  /** Merges a patch, or the patch an updater returns from the value now. */
  set: (patch: Partial<T> | ((current: T) => Partial<T>)) => void
  subscribe: (listener: () => void) => () => void
}

export function useDetachedState<T extends object>(
  initial: T
): DetachedState<T> {
  const [state] = useState<DetachedState<T>>(() => {
    let value = initial
    const listeners = new Set<() => void>()
    return {
      get: () => value,
      set: (patch) => {
        const changes = typeof patch === "function" ? patch(value) : patch
        const keys = Object.keys(changes) as (keyof T)[]
        // As useState does: a write of what is already there wakes no one.
        if (keys.every((key) => Object.is(value[key], changes[key]))) return
        value = { ...value, ...changes }
        for (const listener of listeners) listener()
      },
      subscribe: (listener) => {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    }
  })
  return state
}

/**
 * One reading of a detached state. `select` returns a member or a primitive,
 * never a fresh object: the reader re-renders when what it returns changes.
 */
export function useDetachedValue<T, V>(
  state: DetachedState<T>,
  select: (value: T) => V
): V {
  const read = () => select(state.get())
  return useSyncExternalStore(state.subscribe, read, read)
}

const whole = <T>(value: T) => value

/** Renders from a detached state: the part of the tree its writes reach. */
export function Detached<T>({
  state,
  children,
}: {
  state: DetachedState<T>
  children: (value: T) => ReactNode
}) {
  return children(useDetachedValue(state, whole))
}
