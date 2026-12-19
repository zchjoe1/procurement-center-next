import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { inventoryColumns } from "./inventory-columns"
import type { InventoryLine } from "./inventory-lines-stub"

/** 直接渲染指定列的 cell，验证 0 值弱化与有值保持两种口径。 */
function renderCell(id: string, inv: InventoryLine["inv"]) {
  const cols = inventoryColumns()
  const col = cols.find((c) => "id" in c && c.id === id)
  if (!col || !("cell" in col) || typeof col.cell !== "function") {
    throw new Error(`${id} 列没有 cell 渲染函数`)
  }
  const cellFn = col.cell as unknown as (args: {
    row: { original: InventoryLine; getValue: () => unknown }
  }) => React.ReactNode
  const out = cellFn({
    row: { original: { inv } as InventoryLine, getValue: () => inv[id as keyof typeof inv] },
  })
  return render(<>{out}</>)
}

const baseInv: InventoryLine["inv"] = {
  code: "C1",
  spec: "3.2",
  category: "铁合金",
  qty: 10,
  safety: 5,
  gap: 0,
  batch: 2,
  outQty: 0,
  lot: "",
  pending: 0,
  status: "ok",
}

/** 会被弱化的数字列（到货待检另测，这里测其余五列）。 */
const numericColumns = ["qty", "safety", "gap", "batch", "outQty"] as const

describe("库存数字列 0 值弱化（用户 2026-12-09 选 1）", () => {
  it.each(numericColumns)("%s 列为 0 时显示「—」，不显示「0 吨」", (id) => {
    renderCell(id, { ...baseInv, [id]: 0 })
    expect(screen.getByText("—")).toBeTruthy()
    expect(screen.queryByText("0 吨")).toBeNull()
  })

  it("现存量列为 0 时即使状态缺货也不着黄底（完全退背景）", () => {
    const { container } = renderCell("qty", { ...baseInv, qty: 0, status: "out" })
    expect(screen.getByText("—")).toBeTruthy()
    expect(container.querySelector(".bg-warning\\/15")).toBeNull()
  })

  it.each(numericColumns)("%s 列有值时照常显示带「吨」的加粗数字", (id) => {
    renderCell(id, { ...baseInv, [id]: 12.5 })
    expect(screen.getByText("12.5 吨")).toBeTruthy()
    expect(screen.queryByText("—")).toBeNull()
  })

  it("极小非零值（显示被舍成「0 吨」）也弱化，不留加粗 0 吨", () => {
    renderCell("outQty", { ...baseInv, outQty: 0.04 })
    expect(screen.getByText("—")).toBeTruthy()
    expect(screen.queryByText("0 吨")).toBeNull()
  })

  it("缺口非 0 时保留红底预警（有值的仍跳出来）", () => {
    const { container } = renderCell("gap", { ...baseInv, gap: 8 })
    expect(screen.getByText("8 吨")).toBeTruthy()
    expect(container.querySelector(".bg-destructive\\/8")).toBeTruthy()
  })
})
