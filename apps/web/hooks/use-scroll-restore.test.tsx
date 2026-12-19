import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({
  usePathname: () => "/inventory/product",
}))

import { useScrollRestore } from "./use-scroll-restore"

// The shell scrolls the document at every width (app-shell.tsx), so the hook
// restores window.scrollY, not an inner element's scrollTop. jsdom neither
// scrolls nor keeps scrollY, so both are stubbed here.
function Fixture() {
  const ref = useScrollRestore<HTMLDivElement>()
  return (
    <div ref={ref} data-testid="root">
      <div style={{ height: 2000 }} />
      <div data-slot="data-grid-table-viewport" data-testid="grid-viewport">
        <div style={{ width: 2000 }} />
      </div>
    </div>
  )
}

// From md up the shell hands this div the scroller role (app-shell.tsx):
// its own overflow-y-auto replaces the document as the scroll source.
function ScrollerFixture() {
  const ref = useScrollRestore<HTMLDivElement>()
  return (
    <div
      ref={ref}
      data-testid="scroller"
      style={{ overflowY: "auto", height: 400 }}
    />
  )
}

const KEY = "pcn:scroll:/inventory/product"

function setScrollY(value: number) {
  Object.defineProperty(window, "scrollY", {
    value,
    configurable: true,
    writable: true,
  })
}

function setDocHeight(height: number) {
  Object.defineProperty(document.documentElement, "scrollHeight", {
    value: height,
    configurable: true,
  })
}

let scrolledTo: number[]

describe("useScrollRestore", () => {
  beforeEach(() => {
    sessionStorage.clear()
    setScrollY(0)
    setDocHeight(768)
    scrolledTo = []
    vi.spyOn(window, "scrollTo").mockImplementation((_x, y) => {
      scrolledTo.push(Number(y ?? 0))
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("挂载时把该路由上次的文档滚动位置放回去", async () => {
    sessionStorage.setItem(KEY, "640")
    await act(async () => {
      render(<Fixture />)
    })
    expect(scrolledTo).toContain(640)
  })

  it("内容在首帧之后才长出来时，补一次还原", async () => {
    sessionStorage.setItem(KEY, "640")
    setDocHeight(768) // 首帧还放不下，还原会被夹到 0
    await act(async () => {
      render(<Fixture />)
    })
    await act(async () => {
      setDocHeight(3000)
      await new Promise((r) => setTimeout(r, 60))
    })
    await waitFor(() => expect(scrolledTo).toContain(640))
  })

  it("滚动时记住文档当前位置", async () => {
    await act(async () => {
      render(<Fixture />)
    })
    await act(async () => {
      setScrollY(320)
      fireEvent.scroll(window)
    })
    await waitFor(() => expect(sessionStorage.getItem(KEY)).toBe("320"))
  })

  it("挂载时把表格横向滚动位置也放回去", async () => {
    sessionStorage.setItem("pcn:scroll-x:/inventory/product", "320")
    await act(async () => {
      render(<Fixture />)
    })
    expect(screen.getByTestId("grid-viewport").scrollLeft).toBe(320)
  })

  it("别的路由不复用这条记录", async () => {
    sessionStorage.setItem(KEY, "900")
    sessionStorage.setItem("pcn:scroll:/inventory/material", "120")
    await act(async () => {
      render(<Fixture />)
    })
    expect(scrolledTo).toContain(900)
    expect(sessionStorage.getItem("pcn:scroll:/inventory/material")).toBe("120")
  })

  it("桌面段：滚动容器自己是 scroller 时，恢复它的 scrollTop 而不是 window", async () => {
    sessionStorage.setItem(KEY, "500")
    await act(async () => {
      render(<ScrollerFixture />)
    })
    expect(screen.getByTestId("scroller").scrollTop).toBe(500)
    expect(scrolledTo).not.toContain(500)
  })

  it("桌面段：滚动容器滚动时记住了容器位置", async () => {
    render(<ScrollerFixture />)
    // 等首帧的 settle 跑完（落定后只调一次，不会再拉回 0）。
    await new Promise((r) => setTimeout(r, 100))
    const scroller = screen.getByTestId("scroller")
    // jsdom 会在下一拍把 scrollTop 复位，这里用实例 getter/setter 记住值。
    let top = 0
    Object.defineProperty(scroller, "scrollTop", {
      configurable: true,
      get: () => top,
      set: (value: number) => {
        top = value
      },
    })
    scroller.scrollTop = 280
    fireEvent.scroll(scroller)
    await waitFor(() => expect(sessionStorage.getItem(KEY)).toBe("280"))
  })
})
