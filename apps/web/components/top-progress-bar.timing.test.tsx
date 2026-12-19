import { act, render } from "@testing-library/react"

import { startPageProgress, TopProgressBar } from "./top-progress-bar"

/**
 * The bar's timings are the spec, so they are tested on a fake clock:
 * setTimeout, requestAnimationFrame and performance.now all advance together.
 * A route "commits" when the mocked pathname changes and the bar rerenders.
 */
const route = vi.hoisted(() => ({ pathname: "/analysis/quality" }))

vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(),
}))

const CAP = 0.9
const TAU = 1100

function bar() {
  return document.querySelector<HTMLElement>("[data-slot=top-progress-bar]")
}

function scale() {
  const match = bar()?.style.transform.match(/scaleX\(([\d.e-]+)\)/)
  return match ? Number(match[1]) : null
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

async function start(href = "/inventory/material") {
  // startPageProgress hands off through a microtask; act flushes it.
  await act(async () => {
    startPageProgress(href)
  })
}

function mount() {
  const view = render(<TopProgressBar />)
  return {
    ...view,
    commit(pathname: string) {
      route.pathname = pathname
      view.rerender(<TopProgressBar />)
    },
  }
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "performance",
    ],
  })
  route.pathname = "/analysis/quality"
  window.history.replaceState(null, "", "/analysis/quality")
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("TopProgressBar timing", () => {
  it("renders nothing while idle", () => {
    mount()
    expect(bar()).toBeNull()
  })

  it("is decorative, non-interactive and above every z-50 overlay", async () => {
    mount()
    await start()
    const element = bar()
    expect(element).toHaveAttribute("aria-hidden", "true")
    expect(element).toHaveClass(
      "pointer-events-none",
      "fixed",
      "top-0",
      "z-60",
      "bg-primary"
    )
  })

  it("ramps on CAP * (1 - e^(-t / TAU)) and never reaches the cap while waiting", async () => {
    mount()
    await start()
    advance(TAU)
    // One frame of slack: rAF fires on 16ms ticks.
    expect(scale()).toBeCloseTo(CAP * (1 - Math.exp(-1)), 1)
    advance(10_000 - TAU)
    expect(scale()).toBeGreaterThan(0.89)
    expect(scale()).toBeLessThan(CAP)
    expect(bar()?.style.transition).toContain("transform 0ms")
  })

  it("holds a fast navigation for 400ms, glides to 100% in 350ms, fades in 350ms", async () => {
    const view = mount()
    await start()
    advance(100)
    view.commit("/inventory/material")

    advance(250) // 350ms on screen: still ramping
    expect(bar()?.style.transition).toContain("transform 0ms")
    expect(scale()).toBeLessThan(CAP)

    advance(60) // past 400ms: the eased glide
    expect(bar()?.style.transform).toBe("scaleX(1)")
    expect(bar()?.style.transition).toBe(
      "transform 350ms cubic-bezier(0.22, 1, 0.36, 1)"
    )

    advance(350) // then the fade
    expect(bar()?.style.opacity).toBe("0")
    expect(bar()?.style.transition).toMatch(/^opacity 350ms/)

    advance(350) // and nothing is left
    expect(bar()).toBeNull()
  })

  it("ignores a start while one navigation is already ramping", async () => {
    mount()
    await start()
    advance(600)
    await start("/ledger/controls")
    advance(16)
    // ~616ms into the first ramp, not ~16ms into a second one.
    expect(scale()).toBeCloseTo(CAP * (1 - Math.exp(-616 / TAU)), 1)
  })

  it("force-finishes a navigation that never commits after 12s", async () => {
    mount()
    await start()
    advance(11_990)
    expect(bar()?.style.transition).toContain("transform 0ms")
    advance(20)
    expect(bar()?.style.transform).toBe("scaleX(1)")
    advance(700)
    expect(bar()).toBeNull()
  })

  it("shows a static line under reduced motion and removes it at once", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query === "(prefers-reduced-motion: reduce)",
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList
    )
    const view = mount()
    await start()
    expect(scale()).toBe(1)
    advance(200)
    expect(scale()).toBe(1)
    view.commit("/inventory/material")
    advance(200) // the 400ms minimum, then gone with no glide or fade
    expect(bar()).toBeNull()
  })

  it("does not start for the page already on screen", async () => {
    mount()
    await start("/analysis/quality")
    expect(bar()).toBeNull()
  })

  it("leaves no timer or frame behind when it unmounts mid-navigation", async () => {
    const view = mount()
    await start()
    advance(300)
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
