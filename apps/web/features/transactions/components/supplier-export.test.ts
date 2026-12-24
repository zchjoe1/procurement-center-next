import { beforeEach, describe, expect, it, vi } from "vitest"

import { supplierToEvent } from "@/lib/supplier-events"
import type { SupplierRecord } from "@/lib/supplier-data"

const mocks = vi.hoisted(() => ({
  downloadFile: vi.fn(() => true),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock("./audit-query", async (original) => ({
  ...(await original<typeof import("./audit-query")>()),
  downloadFile: mocks.downloadFile,
}))
vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}))

import { exportSupplierCsv, supplierCsv } from "./supplier-export"

const base: SupplierRecord = {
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

const events = [
  supplierToEvent(base),
  supplierToEvent({
    ...base,
    id: "13",
    name: "山西建元工贸有限公司",
    grade: "未分级",
    materials: "—",
    contact: "—",
    address: "",
    certCount: 3,
    designated: "非定点",
  }),
]

beforeEach(() => {
  mocks.downloadFile.mockClear()
  mocks.downloadFile.mockReturnValue(true)
  mocks.toastSuccess.mockClear()
  mocks.toastError.mockClear()
})

describe("供应商列表 CSV 导出", () => {
  it("表头与值是供应商字段（含电话、UTF-8 BOM 与公式注入防护），不含审计事件列", () => {
    const csv = supplierCsv(events)
    expect(csv.startsWith("\ufeff")).toBe(true)
    const lines = csv.replace(/^\ufeff/, "").split("\n")
    expect(lines[0]).toBe(
      '"供应商","分级","定点","资质(张)","考察(份)","联系人","电话","供货物资","地址"'
    )
    expect(lines[1]).toBe(
      '"宝山钢铁股份有限公司","A级","已定点","4","0","王建阳","—","H08GX、H04GX","上海市宝山区漠河路"'
    )
    expect(lines[2]).toBe(
      '"山西建元工贸有限公司","未分级","非定点","3","0","—","—","—","—"'
    )
    for (const auditField of [
      "actor",
      "action",
      "category",
      "outcome",
      "request_id",
      "review",
    ]) {
      expect(lines[0]).not.toContain(auditField)
    }

    // 公式注入字符前置单引号转义
    const injected = supplierCsv([
      supplierToEvent({
        ...base,
        name: "=CMD|' /C calc'!A0",
        contact: "+13800000000",
        phone: "-028-12345678",
        address: "@evil",
      }),
    ])
    const injLine = injected.replace(/^\ufeff/, "").split("\n")[1]
    expect(injLine).toContain('"\'=CMD|\' /C calc\'!A0"')
    expect(injLine).toContain('"\'+13800000000"')
    expect(injLine).toContain('"\'-028-12345678"')
    expect(injLine).toContain('"\'@evil"')
  })

  it("导出用中文文件名，并提示中文成功 toast", () => {
    exportSupplierCsv(events)
    expect(mocks.downloadFile).toHaveBeenCalledTimes(1)
    const [filename, content, mime] = mocks.downloadFile.mock.calls[0] as unknown as [
      string,
      string,
      string,
    ]
    expect(filename).toMatch(/^供应商列表-\d{4}-\d{2}-\d{2}\.csv$/)
    expect(content).toBe(supplierCsv(events))
    expect(mime).toContain("text/csv")
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "导出完成",
      expect.objectContaining({
        description: expect.stringContaining(filename),
      })
    )
    expect(mocks.toastError).not.toHaveBeenCalled()
  })

  it("浏览器阻止下载时给中文失败提示", () => {
    mocks.downloadFile.mockReturnValue(false)
    exportSupplierCsv(events)
    expect(mocks.toastError).toHaveBeenCalledWith(
      "导出失败",
      expect.objectContaining({ description: "浏览器阻止了下载。" })
    )
  })
})
