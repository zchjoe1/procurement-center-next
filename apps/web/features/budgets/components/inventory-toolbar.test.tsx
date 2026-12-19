import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Toaster } from "sonner"
import { describe, expect, it, vi } from "vitest"

import type { InventoryRowsPayload } from "./inventory-data"
import { inventoryColumns } from "./inventory-columns"
import { ProjectBudget } from "./project-budget"

async function renderInventory() {
  const user = userEvent.setup()
  await act(async () => {
    render(
      <>
        <ProjectBudget inventory demoInventory />
        <Toaster />
      </>
    )
  })
  return { user }
}

const dataRows = () =>
  [...document.querySelectorAll("table tbody tr")].filter(
    (row) => !row.classList.contains("tbl-sum")
  )

const names = () =>
  dataRows().map((row) => row.querySelector("td")?.textContent?.trim() || "")

describe("库存页工具栏 · 中文适配", () => {
  it("状态 chip 是四档库存口径而不是财务词", async () => {
    await renderInventory()
    const bar = screen.getByRole("group", { name: "按状态筛选" })
    const labels = within(bar)
      .getAllByRole("button")
      .map((button) => button.textContent?.trim())
    expect(labels).toEqual(["全部", "缺货", "低于安全", "接近安全", "充足", "未设安全"])
    expect(screen.queryByText("Over Budget")).not.toBeInTheDocument()
    expect(screen.queryByText("Under Budget")).not.toBeInTheDocument()
  })

  it("第二个下拉是分类，不是排序", async () => {
    await renderInventory()
    expect(screen.getByRole("combobox", { name: "按分类筛选" })).toBeTruthy()
    expect(screen.getByText("全部分类")).toBeTruthy()
    expect(screen.queryByRole("combobox", { name: "排序方式" })).toBeNull()
  })

  it("搜索提示是中文库存口径", async () => {
    await renderInventory()
    expect(
      screen.getByPlaceholderText("搜索物料名称 / 规格 / 分类…")
    ).toBeTruthy()
    expect(screen.queryByPlaceholderText("Line, vendor or person...")).toBeNull()
  })

  it("表头有上下排序箭头（含状态列，照质量明细表同款）", async () => {
    await renderInventory()
    const heads = [...document.querySelectorAll("table thead th")]
    const sortable = heads.filter((head) => head.hasAttribute("aria-sort"))
    expect(sortable.length).toBe(8)
  })

  it("点缺货 chip 只剩缺货行", async () => {
    const { user } = await renderInventory()
    expect(dataRows().length).toBe(12)
    await user.click(screen.getByRole("button", { name: "缺货" }))
    expect(dataRows().length).toBeGreaterThan(0)
    expect(dataRows().length).toBeLessThan(12)
  })

  it("搜索按物料名过滤", async () => {
    const { user } = await renderInventory()
    const search = screen.getByPlaceholderText("搜索物料名称 / 规格 / 分类…")
    await user.type(search, "萤石")
    expect(names().length).toBe(1)
    expect(names()[0]).toContain("萤石")
  })

  it("分类下拉按分类过滤", async () => {
    const { user } = await renderInventory()
    await user.click(screen.getByRole("combobox", { name: "按分类筛选" }))
    await user.click(await screen.findByRole("option", { name: "矿石" }))
    expect(names().length).toBeGreaterThan(0)
    expect(names().every((name) => /萤石|铝矾土/.test(name))).toBe(true)
  })

  it("产品库存没有批号 / 到货待检，出库数量还在", async () => {
    await renderInventory()
    const heads = [...document.querySelectorAll("table thead th")].map((h) =>
      h.textContent?.trim()
    )
    expect(heads).toContain("出库数量")
    expect(heads).not.toContain("批号")
    expect(heads).not.toContain("到货待检")
  })

  it("原材料页的批量表头是经济批量，产品页是最小生产量", async () => {
    const user = userEvent.setup()
    await act(async () => {
      render(<ProjectBudget inventory material demoInventory />)
    })
    const heads = [...document.querySelectorAll("table thead th")].map((h) =>
      h.textContent?.trim()
    )
    expect(heads).toContain("经济批量")
    expect(heads).not.toContain("最小生产量")
    // 原材料页保留批号与到货待检（产品页才藏这两列）。
    expect(heads).toContain("批号")
    expect(heads).toContain("到货待检")
    void user
  })

  it("原生分页器点页码会重新取数并更新区间", async () => {
    const payload = (page: number): InventoryRowsPayload => ({
      rows: [],
      total: 120,
      page,
      pageSize: 50,
      pages: 3,
      categories: [],
      summary: {
        total: 120,
        stockQty: 0,
        safetyQty: 0,
        outCount: 0,
        lowCount: 0,
        gapTotal: 0,
        pendingQty: 0,
        outQty: 0,
        outPrevMonth: 0,
        stockDelta: 0,
        stockBaseDate: null,
        stockTrend: [],
        stockTrendBase: null,
      },
      updatedAt: "2026-11-27",
      fetchedAt: "2026-11-28T00:00:00Z",
    })
    const fetchSpy = vi.fn(async (_url: string | URL | Request) => ({
      ok: true,
      status: 200,
      json: async () => payload(2),
    }))
    vi.stubGlobal("fetch", fetchSpy)
    try {
      const user = userEvent.setup()
      await act(async () => {
        render(<ProjectBudget inventory initialData={payload(1)} />)
      })
      expect(screen.getByText(/1 - 50 \/ 共 120 项/)).toBeTruthy()
      // 更新时间在标题栏，不混进分页信息。
      expect(screen.getByText(/^更新于 2026-11-27 \d{2}:\d{2}$/)).toBeTruthy()
      expect(
        document.querySelector('[data-slot="data-grid-pagination"]')?.textContent
      ).not.toContain("更新于")
      await user.click(screen.getByRole("button", { name: "第 2 页" }))
      await waitFor(() =>
        expect(screen.getByText(/51 - 100 \/ 共 120 项/)).toBeTruthy()
      )
      expect(String(fetchSpy.mock.calls[0]?.[0])).toContain("page=2&pageSize=50")
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("表头排序菜单把排序参数发到服务端全量接口", async () => {
    const data: InventoryRowsPayload = {
      rows: [],
      total: 120,
      page: 1,
      pageSize: 50,
      pages: 3,
      categories: [],
      summary: {
        total: 120,
        stockQty: 0,
        safetyQty: 0,
        outCount: 0,
        lowCount: 0,
        gapTotal: 0,
        pendingQty: 0,
        outQty: 0,
        outPrevMonth: 0,
        stockDelta: 0,
        stockBaseDate: null,
        stockTrend: [],
        stockTrendBase: null,
      },
      updatedAt: null,
      fetchedAt: "2026-11-28T00:00:00Z",
    }
    const fetchSpy = vi.fn(async (_url: string | URL | Request) => ({
      ok: true,
      status: 200,
      json: async () => data,
    }))
    vi.stubGlobal("fetch", fetchSpy)
    try {
      const user = userEvent.setup()
      await act(async () => {
        render(<ProjectBudget inventory initialData={data} />)
      })
      const table = screen.getByRole("table")
      await user.click(within(table).getByRole("button", { name: "现存量" }))
      await user.click(await screen.findByRole("menuitem", { name: "升序" }))
      await waitFor(() =>
        expect(String(fetchSpy.mock.calls[0]?.[0])).toContain(
          "sort=qty&dir=asc"
        )
      )
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("取数失败时显示错误态，不回落演示库存", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 502,
        json: async () => ({ error: "桥断了" }),
      }))
    )
    try {
      await act(async () => {
        render(<ProjectBudget inventory />)
      })
      expect(await screen.findByText("库存数据加载失败")).toBeTruthy()
      expect(document.querySelector("table")).toBeNull()
      expect(screen.queryByText("电焊条CHE502")).toBeNull()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("只给现存量单元格着色：不足为黄、充足为绿", async () => {
    await renderInventory()
    const qtyCells = [...document.querySelectorAll("tbody tr")].map(
      (tr) => tr.children[2]?.innerHTML ?? ""
    )
    expect(qtyCells.some((html) => html.includes("bg-warning/15"))).toBe(true)
    expect(qtyCells.some((html) => html.includes("bg-success/15"))).toBe(true)
    // 其他列不带底色。
    const safetyCell = document.querySelector("tbody tr")?.children[3]
    expect(safetyCell?.innerHTML).not.toContain("bg-warning/15")
    expect(safetyCell?.innerHTML).not.toContain("bg-success/15")
  })

  it("照原表模式：name 列是唯一 autoSize 吸收列，其余列全部禁缩放", () => {
    const columns = inventoryColumns()
    const name = columns.find(
      (column) => "id" in column && column.id === "name"
    )
    expect(name).toBeDefined()
    expect(name && "meta" in name ? name.meta?.autoSize : undefined).toBe(true)
    const resizable = columns.filter(
      (column) => "id" in column && column.id !== "name"
    )
    for (const column of resizable) {
      expect(
        "enableResizing" in column ? column.enableResizing : undefined
      ).toBe(false)
    }
  })
})
