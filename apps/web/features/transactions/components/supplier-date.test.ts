import { describe, expect, it } from "vitest"

import { supplierToEvent } from "@/lib/supplier-events"
import type { SupplierRecord } from "@/lib/supplier-data"
import {
  supplierDateMs,
  supplierDateOnly,
  supplierDateText,
} from "./supplier-date"

const row: SupplierRecord = {
  id: "12",
  name: "宝山钢铁股份有限公司",
  grade: "A级",
  materials: "H08GX、H04GX",
  contact: "王建阳",
  phone: "—",
  address: "上海市宝山区漠河路",
  certCount: 4,
  visitCount: 0,
  designated: "已定点",
  expiringSoon: 0,
  version: 1,
  createdAt: "2026-12-07T06:17:17.345Z",
}

describe("供应商建档时间", () => {
  it("supplierToEvent 把 createdAt 映射到事件 at 与 supplier.createdAt", () => {
    const event = supplierToEvent(row)
    expect(event.supplier?.createdAt).toBe("2026-12-07T06:17:17.345Z")
    expect(event.at).toBe("2026-12-07T06:17:17.345Z")
  })

  it("真实时间按 UTC 显示为 YYYY-MM-DD HH:mm / YYYY-MM-DD", () => {
    expect(supplierDateText("2026-12-07T06:17:17.345Z")).toBe(
      "2026-12-07 06:17"
    )
    expect(supplierDateOnly("2026-12-07T06:17:17.345Z")).toBe("2026-12-07")
  })

  it("空值/非法值统一「未记录」，不会出现 NaN", () => {
    for (const value of [undefined, null, "", "   ", "not-a-date"]) {
      expect(supplierDateText(value)).toBe("未记录")
      expect(supplierDateOnly(value)).toBe("未记录")
      expect(supplierDateText(value)).not.toContain("NaN")
      expect(supplierDateOnly(value)).not.toContain("NaN")
    }
  })

  it("缺失 createdAt 的事件仍能安全展示「未记录」，内部 at 保持可解析", () => {
    const event = supplierToEvent({ ...row, createdAt: "" })
    expect(event.supplier?.createdAt).toBe("")
    expect(supplierDateText(event.supplier?.createdAt)).toBe("未记录")
    expect(Number.isNaN(Date.parse(event.at))).toBe(false)
  })

  it("排序键：真实时间毫秒，缺失/非法为 -Infinity 且不产生 NaN", () => {
    expect(supplierDateMs("2026-12-07T06:17:17.345Z")).toBe(
      Date.parse("2026-12-07T06:17:17.345Z")
    )
    for (const value of [undefined, null, "", "bad"]) {
      const sortKey = supplierDateMs(value)
      expect(sortKey).toBe(Number.NEGATIVE_INFINITY)
      expect(Number.isNaN(sortKey)).toBe(false)
    }
  })
})
