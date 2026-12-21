// @vitest-environment node
import { describe, expect, it } from "vitest"

import type { SupplierRecord } from "@/lib/supplier-data"
import { slimSupplierEvents, supplierToEvent } from "./supplier-events"

const row: SupplierRecord = {
  id: "12",
  name: "测试供应商",
  grade: "A级",
  materials: "H08GX",
  contact: "张三",
  phone: "—",
  address: "测试地址",
  certCount: 2,
  visitCount: 1,
  designated: "已定点",
  expiringSoon: 0,
  version: 1,
  createdAt: "2026-12-07T06:17:17.345Z",
  yearSupplyCents: 100,
  yearInvoiceCount: 1,
  yearMaterials: ["H08GX"],
  yearMaterialAmounts: [{ name: "H08GX", cents: 100 }],
  yearTotals: [{ year: 2026, cents: 100 }],
}

describe("slimSupplierEvents（性能审计 A2）", () => {
  it("首屏事件去掉 4 块抽屉明细，列表需要的字段（summary / yearMaterials / certCount）保留", () => {
    const event = supplierToEvent(row, {
      certs: [
        {
          id: 1,
          type: "cert",
          name: "营业执照",
          certNo: "",
          expiryDate: "",
          expiring: false,
          expired: false,
          filename: "",
        },
      ],
      visits: [{ id: 9, visitDate: "2026-01-01", title: "考察", conclusion: "", rating: 0 }],
    })
    const [slim] = slimSupplierEvents([event])

    expect(slim.supplier?.yearMaterialAmounts).toBeUndefined()
    expect(slim.supplier?.yearTotals).toBeUndefined()
    expect(slim.supplier?.certs).toBeUndefined()
    expect(slim.supplier?.visits).toBeUndefined()
    expect(slim.supplier?.yearMaterials).toEqual(["H08GX"])
    expect(slim.supplier?.certCount).toBe(2)
    expect(slim.summary).toBe(event.summary)
    // 原事件不被原地修改
    expect(event.supplier?.certs).toHaveLength(1)
    expect(event.supplier?.yearTotals).toHaveLength(1)
  })

  it("无 supplier 的台账事件原样返回", () => {
    const events = [{ id: "TXN-1" } as never]
    expect(slimSupplierEvents(events)).toEqual(events)
  })
})
