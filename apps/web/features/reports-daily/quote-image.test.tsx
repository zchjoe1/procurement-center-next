import { render, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { QUOTE_IMAGE_ID, QuoteImage } from "./quote-image"
import type { QuoteRow } from "./quote-data"

function row(partial: Partial<QuoteRow> & Pick<QuoteRow, "id" | "name" | "category">): QuoteRow {
  return {
    unit: "元/吨",
    price: 100,
    prev: 100,
    delta: 0,
    pct: 0,
    trend: [],
    dailyUseT: null,
    hasPrev: true,
    quoteDate: "2026-12-28",
    stale: false,
    order: 0,
    search: partial.name.toLowerCase(),
    ...partial,
  }
}

const ROWS: QuoteRow[] = [
  row({ id: "spot-1", name: "1#铜", category: "有色现货", price: 99320, prev: 99320, order: 0 }),
  row({ id: "steel-1", name: "螺纹钢(天津)", category: "钢铁原料", price: 3280, prev: 3280, delta: 3, order: 0 }),
  row({ id: "fut-1", name: "螺纹钢主连", category: "期货行情", price: 2978, prev: 2973, delta: 5, pct: 0.17, order: 0 }),
  row({
    id: "inv-1",
    name: "盘条H08A",
    category: "库存速览",
    unit: "吨",
    price: 2540,
    prev: 2540,
    dailyUseT: 86.4,
    order: 0,
  }),
]

describe("QuoteImage", () => {
  it("导出图版四个板块均由 ReUI DataGrid 承载，不留原生手写 table", () => {
    const { container } = render(<QuoteImage rows={ROWS} quoteDate="2026-12-28" />)
    const node = container.querySelector(`#${QUOTE_IMAGE_ID}`)
    expect(node).toBeTruthy()

    const tables = node!.querySelectorAll("table")
    expect(tables).toHaveLength(4)
    for (const table of tables) {
      expect(table.getAttribute("data-slot")).toBe("data-grid-table")
    }

    const grid = node!.querySelectorAll('[data-slot="data-grid-table"]')
    expect(grid).toHaveLength(4)
    expect(within(grid[0] as HTMLElement).getByText("涨跌额")).toBeInTheDocument()
    expect(within(grid[0] as HTMLElement).getByText("趋势图")).toBeInTheDocument()
    expect(within(grid[2] as HTMLElement).getByText("涨跌幅")).toBeInTheDocument()
    expect(within(grid[3] as HTMLElement).getByText("增减")).toBeInTheDocument()
    expect(within(grid[3] as HTMLElement).getByText("可用天数")).toBeInTheDocument()
  })

  it("库存合计行落在 DataGrid 的 tfoot，五列数据完整", () => {
    const { container } = render(<QuoteImage rows={ROWS} quoteDate="2026-12-28" />)
    const foot = container.querySelector('[data-slot="data-grid-table-foot"]')
    expect(foot).toBeTruthy()
    expect(within(foot as HTMLElement).getByText("合计")).toBeInTheDocument()
    expect(within(foot as HTMLElement).getAllByText("2,540")).toHaveLength(2)
  })
})
