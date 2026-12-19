import { renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useScrollFadeReset } from "./use-scroll-fade-reset"

/**
 * jsdom has neither ResizeObserver nor layout, so both are stood in for: one
 * observer whose callback the test fires, and a scroller whose scrollHeight
 * the test sets. The animations are spies; what Chrome does with them is
 * measured in the browser (docs/DECISIONS.md).
 */
let notify: () => void = () => {}
const observed: Element[] = []
const disconnect = vi.fn()

class FakeResizeObserver {
  constructor(callback: () => void) {
    notify = callback
  }
  observe(element: Element) {
    observed.push(element)
  }
  disconnect = disconnect
}

function scrollerWith(scrollHeight: number) {
  const scroller = document.createElement("main")
  scroller.append(document.createElement("header"))
  scroller.append(document.createElement("section"))
  Object.defineProperty(scroller, "clientHeight", { value: 560 })
  Object.defineProperty(scroller, "scrollHeight", {
    configurable: true,
    get: () => scrollHeight,
  })
  const animation = { cancel: vi.fn(), play: vi.fn() }
  Object.defineProperty(scroller, "getAnimations", {
    value: () => [animation],
  })
  return {
    scroller,
    animation,
    resizeTo: (next: number) => {
      scrollHeight = next
      notify()
    },
  }
}

describe("useScrollFadeReset", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver)
    observed.length = 0
    disconnect.mockClear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("watches the scroller and each of its children", () => {
    const { scroller } = scrollerWith(619)
    renderHook(() => useScrollFadeReset({ current: scroller }))

    expect(observed).toEqual([scroller, ...scroller.children])
  })

  it("restarts the fades once the scroller stops overflowing, and only then", () => {
    const { animation, resizeTo, scroller } = scrollerWith(619)
    renderHook(() => useScrollFadeReset({ current: scroller }))

    resizeTo(700) // still overflowing
    expect(animation.cancel).not.toHaveBeenCalled()

    resizeTo(560) // fits now
    expect(animation.cancel).toHaveBeenCalledOnce()
    expect(animation.play).toHaveBeenCalledOnce()

    resizeTo(500) // still fits
    resizeTo(619) // overflows again: the timeline is active, nothing to clear
    expect(animation.cancel).toHaveBeenCalledOnce()
  })

  it("leaves a scroller that never overflowed alone", () => {
    const { animation, resizeTo, scroller } = scrollerWith(560)
    renderHook(() => useScrollFadeReset({ current: scroller }))

    resizeTo(500)
    expect(animation.cancel).not.toHaveBeenCalled()
  })

  it("stops watching on unmount", () => {
    const { scroller } = scrollerWith(619)
    const { unmount } = renderHook(() =>
      useScrollFadeReset({ current: scroller })
    )

    unmount()
    expect(disconnect).toHaveBeenCalledOnce()
  })

  it("does nothing where ResizeObserver is missing", () => {
    vi.stubGlobal("ResizeObserver", undefined)
    const { scroller } = scrollerWith(619)

    expect(() =>
      renderHook(() => useScrollFadeReset({ current: scroller }))
    ).not.toThrow()
    expect(observed).toEqual([])
  })
})
