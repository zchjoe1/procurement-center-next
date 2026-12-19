import { describe, expect, it } from "vitest"

import { createColumns } from "./columns"

type AnyColumn = {
  id?: string
  meta?: { autoSize?: boolean }
  columns?: AnyColumn[]
}

/** Every autoSize leaf, with the ids of the groups above it. */
function autoSizeLeaves(columns: AnyColumn[], above: string[] = []) {
  const found: { id: string; above: string[] }[] = []
  for (const column of columns) {
    if (column.columns) {
      found.push(...autoSizeLeaves(column.columns, [...above, column.id ?? ""]))
    } else if (column.meta?.autoSize) {
      found.push({ id: column.id ?? "", above })
    }
  }
  return found
}

describe("createColumns", () => {
  // data-grid-view.tsx draws the statement's first paint with CSS (PREFILL)
  // that widens Line and the header cells above it, the way the grid's
  // autoSize widens them once it has measured. Moving the autoSize flag, or
  // the groups Line sits under, has to move that CSS too.
  it("makes Line the one autoSize column, under the chart key and the lead", () => {
    expect(
      autoSizeLeaves(createColumns({ chart: true }) as AnyColumn[])
    ).toEqual([{ id: "label", above: ["lead", "chart-axis"] }])
  })

  it("keeps Line under the lead with the chart band off", () => {
    expect(
      autoSizeLeaves(createColumns({ chart: false }) as AnyColumn[])
    ).toEqual([{ id: "label", above: ["lead"] }])
  })
})
