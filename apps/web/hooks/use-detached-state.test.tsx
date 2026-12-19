import { useEffect } from "react"
import { act, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"

import {
  Detached,
  useDetachedState,
  useDetachedValue,
  type DetachedState,
} from "./use-detached-state"

interface Overlays {
  open: boolean
  id: string | null
}

type Part = "owner" | "reader" | "row"

// Renders since the mount, counted after each one commits.
const renders: Record<Part, number> = { owner: 0, reader: 0, row: 0 }
function useRenderCount(part: Part) {
  useEffect(() => {
    renders[part] += 1
  })
}
const forget = () => Object.assign(renders, { owner: 0, reader: 0, row: 0 })

/** A row that reads one fact: whether it is the open one. */
function Row({ id, state }: { id: string; state: DetachedState<Overlays> }) {
  useRenderCount("row")
  const mine = useDetachedValue(state, (value) => value.id === id)
  return <li aria-current={mine}>{id}</li>
}

function Reader({ open, id }: Overlays) {
  useRenderCount("reader")
  return <output>{open ? `open ${id}` : "closed"}</output>
}

function Owner({
  onState,
}: {
  onState: (state: DetachedState<Overlays>) => void
}) {
  useRenderCount("owner")
  const overlays = useDetachedState<Overlays>({ open: false, id: null })
  useEffect(() => onState(overlays), [onState, overlays])
  return (
    <>
      <ul>
        <Row id="a" state={overlays} />
        <Row id="b" state={overlays} />
      </ul>
      <Detached state={overlays}>{(value) => <Reader {...value} />}</Detached>
    </>
  )
}

let overlays: DetachedState<Overlays>
const keep = (state: DetachedState<Overlays>) => {
  overlays = state
}

function mount() {
  const view = render(<Owner onState={keep} />)
  forget()
  return view
}

describe("useDetachedState", () => {
  beforeEach(forget)

  it("re-renders the reader on a write, and not the owner", () => {
    mount()

    act(() => overlays.set({ open: true }))

    expect(screen.getByRole("status")).toHaveTextContent("open")
    expect(renders).toEqual({ owner: 0, reader: 1, row: 0 })
  })

  it("re-renders only the rows whose own reading changed", () => {
    mount()

    act(() => overlays.set({ id: "a" }))
    expect(renders.row).toBe(1)
    expect(screen.getByText("a")).toHaveAttribute("aria-current", "true")

    // One row stops being the open one, the other becomes it.
    act(() => overlays.set({ id: "b" }))
    expect(renders.row).toBe(3)
    expect(renders.owner).toBe(0)
  })

  it("reads the value now from a handler, and merges a patch", () => {
    mount()

    act(() => overlays.set({ open: true, id: "a" }))
    act(() => overlays.set((current) => ({ open: !current.open })))

    expect(overlays.get()).toEqual({ open: false, id: "a" })
  })

  it("wakes no one for a write of what is already there", () => {
    mount()

    act(() => overlays.set({ open: false, id: null }))

    expect(renders).toEqual({ owner: 0, reader: 0, row: 0 })
  })

  it("keeps one state across the owner's renders", () => {
    const { rerender } = mount()
    const first = overlays
    act(() => overlays.set({ open: true }))

    rerender(<Owner onState={keep} />)

    expect(overlays).toBe(first)
    expect(screen.getByRole("status")).toHaveTextContent("open")
  })
})
