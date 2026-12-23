import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { inventoryColumns } from "./inventory-columns"
import type { InventoryLine } from "./inventory-lines-stub"

/** 直接渲染 pending 列的 cell，验证 0 值与有值两种口径。 */
function renderPendingCell(inv: InventoryLine["inv"]) {
  const cols = inventoryColumns()
  const col = cols.find((c) => "id" in c && c.id === "pending")
  if (!col || !("cell" in col) || typeof col.cell !== "function") {
    throw new Error("pending 列没有 cell 渲染函数")
  }
  const cellFn = col.cell as unknown as (args: {
    row: { original: InventoryLine; getValue: () => unknown }
  }) => React.ReactNode
  const out = cellFn({
    row: { original: { inv } as InventoryLine, getValue: () => inv.pending },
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

describe("到货待检单元格空值口径", () => {
  it("待检合计为 0 / 无有效批号时显示「—」，不显示「0 吨」", () => {
    renderPendingCell({ ...baseInv, pending: 0, pendingTotal: 0 })
    expect(screen.getByText("—")).toBeTruthy()
    expect(screen.queryByText("0 吨")).toBeNull()
  })

  it("多批号数量列显示加总值（不用「、」拼接）", () => {
    renderPendingCell({
      ...baseInv,
      pending: 5,
      pendingTotal: 10,
      pendingText: "5、5",
      lot: "A66201、A66205",
    })
    expect(screen.getByText("10 吨")).toBeTruthy()
    expect(screen.queryByText("5、5")).toBeNull()
    expect(screen.queryByText("—")).toBeNull()
  })

  it("单行值（微碳铬铁 35）照常显示，不误判为空", () => {
    renderPendingCell({
      ...baseInv,
      pending: 35,
      pendingTotal: 35,
      pendingText: "35",
      lot: "A66210",
    })
    expect(screen.getByText("35 吨")).toBeTruthy()
  })
})
