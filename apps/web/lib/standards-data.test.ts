import { describe, expect, it } from "vitest"

import {
  compareStandardsByOriginalOrder,
  type StandardRow,
} from "./standards-data"

function row(id: number, standardNo: string): StandardRow {
  return {
    id,
    standardNo,
    materialName: "",
    grade: "",
    category: "",
    subcategory: "",
    status: "active",
    replaces: "",
    effectiveDate: "",
    updatedAt: "",
    docId: null,
    docPage: "",
    hasChem: false,
  }
}

describe("compareStandardsByOriginalOrder", () => {
  it("按原件 B 编号数值升序，修订版跟在同号原件后，技原排末尾", () => {
    const rows = [
      row(181, "技原2026-62"),
      row(169, "Q/DGS B 606-2025"),
      row(7, "Q/DGS B 208-2026"),
      row(60, "Q/DGS B 209-2025"),
      row(179, "Q/DGS B 201-2025A"),
      row(52, "Q/DGS B 201-2025"),
      row(58, "Q/DGS B 207-2025"),
      row(53, "Q/DGS B 202-2025"),
    ].sort(compareStandardsByOriginalOrder)

    expect(rows.map((r) => r.standardNo)).toEqual([
      "Q/DGS B 201-2025",
      "Q/DGS B 201-2025A",
      "Q/DGS B 202-2025",
      "Q/DGS B 207-2025",
      "Q/DGS B 208-2026",
      "Q/DGS B 209-2025",
      "Q/DGS B 606-2025",
      "技原2026-62",
    ])
  })
})
