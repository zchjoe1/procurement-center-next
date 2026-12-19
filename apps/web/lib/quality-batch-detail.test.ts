import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  bridgeGet: vi.fn(),
  itemFindMany: vi.fn(),
  itemUpsert: vi.fn(async (_args: { where: { batch: string }; create: { detailJson: string } }) => ({})),
  testFindMany: vi.fn(async () => []),
  testFindFirst: vi.fn(async () => null),
}))

vi.mock("./quality-bridge", () => ({ qualityBridgeGet: mocks.bridgeGet }))
vi.mock("./db", () => ({
  prisma: {
    qualityTestItem: {
      findMany: mocks.itemFindMany,
      upsert: mocks.itemUpsert,
    },
    qualityTest: {
      findMany: mocks.testFindMany,
      findFirst: mocks.testFindFirst,
    },
  },
}))

import { qualityBatchDetail } from "./quality-data"

const ITEM = {
  items: [{ name: "C", standard: "≤0.10" }],
  samples: [{ id: "A68009-1", values: ["0.05"] }],
  remark: "",
}
const rowOf = (batch: string, detail: unknown) => ({
  batch,
  name: "盘条H08A",
  spec: "Φ5.5",
  factory: "八钢",
  judgeDate: "2026-11-27",
  result: "合格",
  status: "已批准",
  detailJson: JSON.stringify(detail),
  syncedAt: "2026-11-27T00:00:00.000Z",
})

beforeEach(() => {
  mocks.bridgeGet.mockReset()
  mocks.itemFindMany.mockReset().mockResolvedValue([])
  mocks.itemUpsert.mockClear()
  mocks.testFindMany.mockReset().mockResolvedValue([])
  mocks.testFindFirst.mockReset().mockResolvedValue(null)
})

describe("检测明细：本地优先 + 写回 + 家族聚合", () => {
  it("本地命中快照时直接返回，一次桥都不打", async () => {
    mocks.itemFindMany.mockResolvedValue([rowOf("A68009", ITEM)])

    const detail = await qualityBatchDetail("A68009")

    expect(detail.entrustNo).toBe("A68009")
    expect(detail.items[0].name).toBe("C")
    expect(detail.items[0].results[0].value).toBe("0.05")
    expect(mocks.bridgeGet).not.toHaveBeenCalled()
    expect(mocks.itemUpsert).not.toHaveBeenCalled()
  })

  it("本地未命中时问桥，并把明细写回本地供下次秒开", async () => {
    mocks.itemFindMany.mockResolvedValue([])
    mocks.bridgeGet.mockResolvedValue({
      columns: ["", "", "", "盘条H08A", "", "八钢", "", "Φ5.5", "", "", "2026-11-27", "合格"],
      rows: [["A68009", "", "", "盘条H08A", "", "八钢", "", "Φ5.5", "", "", "2026-11-27", "合格"]],
      detail: ITEM,
    })

    const detail = await qualityBatchDetail("A68009")

    expect(detail.items[0].name).toBe("C")
    expect(detail.verdict).toBe("合格")
    expect(mocks.bridgeGet).toHaveBeenCalled()
    expect(mocks.itemUpsert).toHaveBeenCalledTimes(1)
    const arg = mocks.itemUpsert.mock.calls[0][0]
    expect(arg.where.batch).toBe("A68009")
    expect(JSON.parse(arg.create.detailJson).samples).toHaveLength(1)
  })

  it("派生批按家族根聚合同族多批的样品", async () => {
    mocks.itemFindMany.mockResolvedValue([
      rowOf("A68009", ITEM),
      rowOf("A68009D", {
        items: ITEM.items,
        samples: [{ id: "A68009D-1", values: ["0.08"] }],
        remark: "",
      }),
    ])

    const detail = await qualityBatchDetail("A68009D")

    expect(detail.items[0].results).toHaveLength(2)
    expect(detail.items[0].results.map((r) => r.value)).toEqual(["0.05", "0.08"])
    expect(mocks.bridgeGet).not.toHaveBeenCalled()
  })

  it("本地和桥都没有时如实报错，不返回空表", async () => {
    mocks.itemFindMany.mockResolvedValue([])
    mocks.bridgeGet.mockResolvedValue({ columns: [], rows: [] })

    await expect(qualityBatchDetail("A68009")).rejects.toThrow("桥里没有")
    expect(mocks.itemUpsert).not.toHaveBeenCalled()
  })
})
