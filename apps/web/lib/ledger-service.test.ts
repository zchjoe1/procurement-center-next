// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  contractFindMany: vi.fn(),
  contractCount: vi.fn(),
  contractAggregate: vi.fn(),
  contractGroupBy: vi.fn(),
  invoiceFindMany: vi.fn(),
  invoiceCount: vi.fn(),
  invoiceAggregate: vi.fn(),
  queryRaw: vi.fn(),
}))

vi.mock("./db", () => ({
  prisma: {
    ledgerContract: {
      findMany: mocks.contractFindMany,
      count: mocks.contractCount,
      aggregate: mocks.contractAggregate,
      groupBy: mocks.contractGroupBy,
    },
    ledgerInvoice: {
      findMany: mocks.invoiceFindMany,
      count: mocks.invoiceCount,
      aggregate: mocks.invoiceAggregate,
    },
    ledgerAttachment: { groupBy: vi.fn(async () => []) },
    $queryRawUnsafe: mocks.queryRaw,
  },
}))

import {
  ledgerContracts,
  ledgerInvoices,
  ledgerSummary,
} from "./ledger-service"

beforeEach(() => {
  vi.clearAllMocks()
  mocks.queryRaw.mockResolvedValue([])
})

const contractPerson = (person: string) => ({
  OR: [
    { makerCode: person },
    { makerName: person },
    { makerPk: person },
  ],
})

const invoicePerson = (person: string) => ({
  OR: [
    { bizCode: person },
    { bizName: person },
    { bizPk: person },
  ],
})

describe("台账按工号分权", () => {
  it("合同列表只查本人工号经手的记录", async () => {
    mocks.contractFindMany.mockResolvedValue([])
    mocks.contractCount.mockResolvedValue(0)

    await ledgerContracts({ month: "2026-12", status: "1" }, "000271")

    expect(mocks.contractFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          month: "2026-12",
          statusCode: "1",
          AND: [contractPerson("000271")],
        },
      })
    )
    expect(mocks.contractCount).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { month: "2026-12", statusCode: "1", AND: [contractPerson("000271")] },
      })
    )
  })

  it("发票列表只查本人工号经手的记录", async () => {
    mocks.invoiceFindMany.mockResolvedValue([])
    mocks.invoiceCount.mockResolvedValue(0)

    await ledgerInvoices({ month: "2026-12" }, "000268")

    expect(mocks.invoiceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          month: "2026-12",
          AND: [invoicePerson("000268")],
        },
      })
    )
  })

  it("未绑工号（空串/空白）一律空集，不查库", async () => {
    const contracts = await ledgerContracts({ page: "2", pageSize: "25" }, "   ")
    expect(contracts).toMatchObject({ rows: [], total: 0, page: 2, pages: 1 })
    expect(mocks.contractFindMany).not.toHaveBeenCalled()
    expect(mocks.contractCount).not.toHaveBeenCalled()

    const invoices = await ledgerInvoices({}, "")
    expect(invoices).toMatchObject({ rows: [], total: 0, page: 1, pages: 1 })
    expect(mocks.invoiceFindMany).not.toHaveBeenCalled()

    const summary = await ledgerSummary(undefined, "")
    expect(summary.contracts).toEqual({ n: 0, amountCents: 0 })
    expect(summary.invoices).toEqual({ n: 0, amountCents: 0 })
    expect(summary.monthly).toEqual([])
    expect(summary.topSuppliers).toEqual([])
    expect(mocks.contractAggregate).not.toHaveBeenCalled()
    expect(mocks.invoiceAggregate).not.toHaveBeenCalled()
    expect(mocks.contractGroupBy).not.toHaveBeenCalled()
  })

  it("汇总/状态分布/月度走势/TOP 供应商都带本人工号条件", async () => {
    mocks.contractAggregate.mockResolvedValue({
      _count: 1,
      _sum: { amountCents: BigInt(100) },
    })
    mocks.invoiceAggregate.mockResolvedValue({
      _count: 2,
      _sum: { amountCents: BigInt(200) },
    })
    mocks.contractGroupBy.mockResolvedValue([
      { statusCode: "1", _count: 1 },
    ])

    await ledgerSummary("2026-12", "000271")

    expect(mocks.contractAggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { month: "2026-12", AND: [contractPerson("000271")] },
      })
    )
    expect(mocks.invoiceAggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { month: "2026-12", AND: [invoicePerson("000271")] },
      })
    )
    expect(mocks.contractGroupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { month: "2026-12", AND: [contractPerson("000271")] },
      })
    )
    // 月度走势与 TOP 供应商是裸 SQL：两个查询都必须把工号作为参数传进去
    const rawCalls = mocks.queryRaw.mock.calls.filter(([, ...args]) =>
      args.includes("000271")
    )
    expect(rawCalls.length).toBeGreaterThanOrEqual(2)
  })
})
