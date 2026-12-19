import { describe, expect, it } from "vitest"

import { createOrderColumns } from "./order-columns"

describe("createOrderColumns", () => {
  // order-table.tsx draws the queue's first paint with CSS that widens the
  // customer column, the way the grid's autoSize widens it once it has
  // measured. Moving the autoSize flag has to move that CSS too.
  it("makes Customer the one autoSize column", () => {
    const columns = createOrderColumns({ onView: () => {} })

    expect(
      columns.filter((column) => column.meta?.autoSize).map(({ id }) => id)
    ).toEqual(["customer"])
  })
})
