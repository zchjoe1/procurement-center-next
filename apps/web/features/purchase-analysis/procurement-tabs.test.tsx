import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { ProcurementTabs, ProcurementTabsInline } from "./procurement-tabs"

let search = new URLSearchParams()

vi.mock("next/navigation", () => ({
  usePathname: () => "/analysis/procurement",
  useSearchParams: () => search,
}))

describe("ProcurementTabs", () => {
  it("renders the site pill tabs with 采购报表 active by default", () => {
    search = new URLSearchParams()
    render(<ProcurementTabs />)

    const report = screen.getByRole("tab", { name: "采购报表" })
    const price = screen.getByRole("tab", { name: "价格趋势" })
    const starmap = screen.getByRole("tab", { name: "供应关系" })
    expect(report).toHaveAttribute("href", "/analysis/procurement")
    expect(price).toHaveAttribute("href", "/analysis/procurement?view=price")
    expect(starmap).toHaveAttribute(
      "href",
      "/analysis/procurement?view=starmap"
    )
    expect(report).toHaveAttribute("aria-selected", "true")
    expect(price).toHaveAttribute("aria-selected", "false")
    expect(starmap).toHaveAttribute("aria-selected", "false")
  })

  it("marks 供应关系 active when view=starmap", () => {
    search = new URLSearchParams("view=starmap")
    render(<ProcurementTabs />)

    expect(screen.getByRole("tab", { name: "供应关系" })).toHaveAttribute(
      "aria-selected",
      "true"
    )
    expect(screen.getByRole("tab", { name: "采购报表" })).toHaveAttribute(
      "aria-selected",
      "false"
    )
  })

  it("marks 价格趋势 active when view=price", () => {
    search = new URLSearchParams("view=price")
    render(<ProcurementTabs />)

    expect(screen.getByRole("tab", { name: "价格趋势" })).toHaveAttribute(
      "aria-selected",
      "true"
    )
    expect(screen.getByRole("tab", { name: "采购报表" })).toHaveAttribute(
      "aria-selected",
      "false"
    )
    expect(screen.getByRole("tab", { name: "供应关系" })).toHaveAttribute(
      "aria-selected",
      "false"
    )
  })

  it("keeps the selected year when switching back to 采购报表", () => {
    search = new URLSearchParams("year=2025")
    render(<ProcurementTabs />)
    expect(screen.getByRole("tab", { name: "采购报表" })).toHaveAttribute(
      "href",
      "/analysis/procurement?year=2025"
    )
    // 价格趋势不接年份参数，不受影响
    expect(screen.getByRole("tab", { name: "价格趋势" })).toHaveAttribute(
      "href",
      "/analysis/procurement?view=price"
    )
  })

  it("inline mobile tabs use the two-character short labels", () => {
    search = new URLSearchParams("view=starmap")
    render(<ProcurementTabsInline />)

    const report = screen.getByRole("tab", { name: "报表" })
    const price = screen.getByRole("tab", { name: "趋势" })
    const starmap = screen.getByRole("tab", { name: "关系" })
    expect(report).toHaveAttribute("aria-selected", "false")
    expect(price).toHaveAttribute("aria-selected", "false")
    expect(starmap).toHaveAttribute("aria-selected", "true")
  })
})
