import { isInAppNavigation, startPageProgress } from "./top-progress-bar"

/**
 * The click filter is what keeps the bar from firing and then hanging. Every
 * exclusion in the spec gets a case; the one in-app link is the control.
 */
function click(
  attrs: Record<string, string>,
  init: MouseEventInit = {},
  before?: (event: MouseEvent) => void
) {
  const anchor = document.createElement("a")
  for (const [key, value] of Object.entries(attrs)) {
    anchor.setAttribute(key, value)
  }
  document.body.append(anchor)

  let result: boolean | undefined
  const listener = (event: Event) => {
    before?.(event as MouseEvent)
    result = isInAppNavigation(event as MouseEvent)
    event.preventDefault()
  }
  document.addEventListener("click", listener, true)
  anchor.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true, ...init })
  )
  document.removeEventListener("click", listener, true)
  anchor.remove()

  return result
}

describe("isInAppNavigation", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/analysis/quality?view=quarter")
  })

  it("accepts a plain link to another page", () => {
    expect(click({ href: "/inventory/material" })).toBe(true)
    expect(click({ href: "/analysis/quality?view=month" })).toBe(true)
    expect(click({ href: "http://localhost:3000/reports" })).toBe(true)
  })

  it("accepts a click on something inside the link", () => {
    const anchor = document.createElement("a")
    anchor.href = "/inventory/material"
    const icon = document.createElement("span")
    anchor.append(icon)
    document.body.append(anchor)
    let result: boolean | undefined
    const listener = (event: Event) => {
      result = isInAppNavigation(event as MouseEvent)
      event.preventDefault()
    }
    document.addEventListener("click", listener, true)
    icon.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true })
    )
    document.removeEventListener("click", listener, true)
    anchor.remove()
    expect(result).toBe(true)
  })

  it("ignores what the browser would handle itself", () => {
    expect(click({ href: "/inventory/material" }, { button: 1 })).toBe(false)
    expect(click({ href: "/inventory/material" }, { button: 2 })).toBe(false)
    expect(click({ href: "/inventory/material" }, { metaKey: true })).toBe(false)
    expect(click({ href: "/inventory/material" }, { ctrlKey: true })).toBe(false)
    expect(click({ href: "/inventory/material" }, { shiftKey: true })).toBe(false)
    expect(click({ href: "/inventory/material" }, { altKey: true })).toBe(false)
    expect(click({ href: "/inventory/material", target: "_blank" })).toBe(false)
    expect(click({ href: "/inventory/material", download: "" })).toBe(false)
  })

  it("ignores an event something earlier already prevented", () => {
    expect(
      click({ href: "/inventory/material" }, {}, (event) =>
        event.preventDefault()
      )
    ).toBe(false)
  })

  it("ignores links that do not lead to another page", () => {
    expect(click({})).toBe(false)
    expect(click({ href: "#details" })).toBe(false)
    expect(click({ href: "https://reui.io/" })).toBe(false)
    expect(click({ href: "mailto:hello@example.com" })).toBe(false)
    expect(click({ href: "/api/health" })).toBe(false)
    expect(click({ href: "/_next/static/chunk.js" })).toBe(false)
    expect(click({ href: "/report.pdf" })).toBe(false)
    expect(click({ href: "/favicon.ico" })).toBe(false)
  })

  it("ignores the current page again, however it is spelled", () => {
    expect(click({ href: "/analysis/quality?view=quarter" })).toBe(false)
    expect(click({ href: "/analysis/quality?view=quarter#top" })).toBe(false)
    expect(click({ href: "/analysis/quality/?view=quarter" })).toBe(false)
    window.history.replaceState(null, "", "/ledger/transactions?q=a%20b")
    expect(click({ href: "/ledger/transactions?q=a+b" })).toBe(false)
    expect(click({ href: "/ledger/transactions?q=a%20c" })).toBe(true)
  })
})

describe("startPageProgress", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/analysis/quality?view=quarter")
  })

  async function dispatched(run: () => void) {
    const spy = vi.spyOn(window, "dispatchEvent")
    run()
    // The event goes out in a microtask, after the caller's render.
    expect(spy).not.toHaveBeenCalled()
    await Promise.resolve()
    const names = spy.mock.calls.map(([event]) => event.type)
    spy.mockRestore()
    return names
  }

  it("announces a navigation to another route", async () => {
    expect(
      await dispatched(() => startPageProgress("/inventory/material"))
    ).toEqual(["margin:page-progress-start"])
    expect(await dispatched(() => startPageProgress())).toEqual([
      "margin:page-progress-start",
    ])
  })

  it("does nothing for the current path and query", async () => {
    expect(
      await dispatched(() => startPageProgress("/analysis/quality?view=quarter"))
    ).toEqual([])
    expect(
      await dispatched(() =>
        startPageProgress("http://localhost:3000/analysis/quality?view=quarter#x")
      )
    ).toEqual([])
  })
})
