// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  invoiceFindMany: vi.fn(),
  contractFindMany: vi.fn(),
}))

vi.mock("./db", () => ({
  prisma: {
    ledgerInvoice: { findMany: mocks.invoiceFindMany },
    ledgerContract: { findMany: mocks.contractFindMany },
  },
}))

import { exportLedgerCsv } from "./ledger-export"

beforeEach(() => {
  mocks.invoiceFindMany.mockReset()
  mocks.contractFindMany.mockReset()
})

describe("台账导出 CSV", () => {
  it("发票：BOM + 中文表头 + 金额按元 + 状态中文 + 逗号/引号转义", async () => {
    mocks.invoiceFindMany.mockResolvedValue([
      {
        billcode: "INV001",
        billdate: "2026-12-18 09:00:00",
        supplierName: '供应商,"甲"',
        amountCents: BigInt(1234567),
        statusCode: "3",
        currency: "人民币",
        buyMethod: "公开招标",
        bizName: "张三",
        month: "2026-12",
      },
    ])
    const csv = await exportLedgerCsv("invoice", { month: "2026-12" }, "000271")
    expect(csv.startsWith("\uFEFF")).toBe(true)
    const lines = csv.replace(/^\uFEFF/, "").split("\r\n")
    expect(lines[0]).toBe("发票单号,日期,供应商,价税合计,状态,币种,采购方式,业务员,月份")
    expect(lines[1]).toBe('INV001,2026-12-18 09:00:00,"供应商,""甲""",12345.67,审批通过,人民币,公开招标,张三,2026-12')
    expect(lines[2]).toBe("")
  })

  it("合同：不导税额列，筛选条件透传 prisma where", async () => {
    mocks.contractFindMany.mockResolvedValue([
      {
        billcode: "C001",
        makedate: "2026-12-01 10:00:00",
        name: "10月镍粉",
        vendorName: "金昌公司",
        amountCents: BigInt(20000000),
        statusCode: "1",
        month: "2026-12",
      },
    ])
    const csv = await exportLedgerCsv(
      "contract",
      { month: "2026-12", status: "1", q: "镍粉" },
      "000271"
    )
    const lines = csv.replace(/^\uFEFF/, "").split("\r\n")
    expect(lines[0]).toBe("合同单号,签订日,合同名称,供应商,价税合计,状态,月份")
    expect(lines[1]).toBe("C001,2026-12-01 10:00:00,10月镍粉,金昌公司,200000,生效,2026-12")
    expect(mocks.contractFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          month: "2026-12",
          statusCode: "1",
          OR: [
            { billcode: { contains: "镍粉" } },
            { name: { contains: "镍粉" } },
            { vendorName: { contains: "镍粉" } },
          ],
          AND: [
            {
              OR: [
                { makerCode: "000271" },
                { makerName: "000271" },
                { makerPk: "000271" },
              ],
            },
          ],
        },
        orderBy: { makedate: "desc" },
      })
    )
  })

  it("未绑工号拒绝导出，且发票 where 带业务员分权条件", async () => {
    await expect(
      exportLedgerCsv("invoice", {}, "")
    ).rejects.toThrow("未绑定 NC 工号")
    expect(mocks.invoiceFindMany).not.toHaveBeenCalled()

    mocks.invoiceFindMany.mockResolvedValue([])
    await exportLedgerCsv("invoice", {}, "000271")
    expect(mocks.invoiceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            {
              OR: [
                { bizCode: "000271" },
                { bizName: "000271" },
                { bizPk: "000271" },
              ],
            },
          ],
        },
      })
    )
  })

  it("公式注入防护：= + - @ 开头的文本字段前置单引号，数值金额不受影响", async () => {
    mocks.invoiceFindMany.mockResolvedValue([
      {
        billcode: "=SUM(A1:A2)",
        billdate: "2026-12-18 09:00:00",
        supplierName: "+EVIL@corp",
        amountCents: BigInt(-5000),
        statusCode: "3",
        currency: "人民币",
        buyMethod: "@cmd",
        bizName: "-张三",
        month: "2026-12",
      },
    ])
    const csv = await exportLedgerCsv("invoice", { month: "2026-12" }, "000271")
    const line = csv.replace(/^\uFEFF/, "").split("\r\n")[1]
    expect(line).toContain("'=SUM(A1:A2)")
    expect(line).toContain("'+EVIL@corp")
    expect(line).toContain("'@cmd")
    expect(line).toContain("'-张三")
    expect(line).toContain(",-50,")
  })
})
