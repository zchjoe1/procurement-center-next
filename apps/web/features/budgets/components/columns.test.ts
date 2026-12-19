import { describe, expect, it } from "vitest"

import { COLUMNS } from "./columns"

describe("COLUMNS", () => {
  // project-budget.tsx draws the grid's first paint with CSS (PREFILL) that
  // widens Schedule, the way the grid's autoSize widens it once it has
  // measured. Moving the autoSize flag has to move that CSS too.
  it("makes Schedule the one autoSize column", () => {
    expect(
      COLUMNS.filter((column) => column.meta?.autoSize).map(({ id }) => id)
    ).toEqual(["schedule"])
  })
})
