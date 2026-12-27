import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { MobileQuoteList } from "./mobile-quote-list"
import type { QuoteRow } from "./quote-data"

function row(overrides: Partial<QuoteRow> = {}): QuoteRow {
  return {
    id: "cu-1",
    name: "电解铜",
    category: "有色现货",
    unit: "元/吨",
    price: 78000,
    prev: 77000,
    delta: 1000,
    pct: 1.3,
    trend: [76000, 77000, 78000],
    dailyUseT: null,
    hasPrev: true,
    quoteDate: "2026-12-27",
    stale: false,
    order: 1,
    search: "电解铜",
    ...overrides,
  }
}

describe("MobileQuoteList", () => {
  it("renders each group section with ReUI Frame and Badge, not handwritten card chrome", () => {
    const { container } = render(
      <MobileQuoteList rows={[row(), row({ id: "inv-1", name: "原料库存", category: "库存速览", unit: "吨", price: 500, prev: 480, delta: 20, pct: 0, trend: [], dailyUseT: 10, hasPrev: true })]} />
    )

    // ReUI Frame card shell instead of <section class="rounded-xl border bg-card">
    expect(container.querySelectorAll('[data-slot="frame"]').length).toBe(2)
    expect(container.querySelectorAll("section.rounded-xl")).toHaveLength(0)

    // The group average change is a ReUI Badge, same primitive as the row delta
    expect(screen.getByText(/均 \+1\.30%/).closest('[data-slot="badge"]')).not.toBeNull()
    expect(container.querySelectorAll('[data-slot="badge"]').length).toBeGreaterThanOrEqual(3)

    // Five-column mobile table is rendered by ReUI DataGrid, not a handwritten <table>
    expect(container.querySelectorAll('[data-slot="data-grid-table"]')).toHaveLength(2)
    expect(container.querySelectorAll('table:not([data-slot="data-grid-table"])')).toHaveLength(0)
    expect(container.querySelectorAll('[data-mobile-quote-grid] col')).toHaveLength(10)
    expect(screen.getByText("有色现货")).toBeInTheDocument()
    expect(screen.getByText("库存速览")).toBeInTheDocument()
    expect(screen.getByText("可用天数")).toBeInTheDocument()
  })

  it("uses unique col keys so React does not warn on repeated column widths", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      render(<MobileQuoteList rows={[row(), row({ id: "inv-1", name: "原料库存", category: "库存速览", unit: "吨", price: 500, prev: 480, delta: 20, pct: 0, trend: [], dailyUseT: 10, hasPrev: true })]} />)
      expect(error.mock.calls.some((args) => String(args[0]).includes("same key"))).toBe(false)
    } finally {
      error.mockRestore()
    }
  })
})
