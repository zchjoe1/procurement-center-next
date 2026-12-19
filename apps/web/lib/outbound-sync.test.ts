import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock("./nc-bridge", () => ({ bridgeGet: mocks.get }))

import { fetchOutboundByShortCode, outboundMonths } from "./outbound-sync"

beforeEach(() => mocks.get.mockReset())

describe("原材料月度出库映射", () => {
  it("本月/上月按自然月算，跨年不丢", () => {
    expect(outboundMonths(new Date(2026, 0, 15))).toEqual({
      current: "2026-01",
      previous: "2025-12",
    })
    expect(outboundMonths(new Date(2026, 11, 1))).toEqual({
      current: "2026-12",
      previous: "2026-11",
    })
  })

  it("长码→短码映射后累加出库，未映射的丢弃", async () => {
    mocks.get
      .mockResolvedValueOnce({
        columns: ["short_code", "long_code"],
        rows: [
          ["1401068", "14010000000210"],
          ["1203219", "12039400000001"],
        ],
      })
      .mockResolvedValueOnce({
        zh_columns: ["原材料编码", "原材料名称", "出库数量"],
        rows: [
          ["14010000000210", "氮化铬铁", "12.5"],
          ["14010000000210", "氮化铬铁(另一仓)", "2.5"],
          ["99999999999999", "无映射物料", "100"],
          ["12039400000001", "不锈钢丝", "3"],
          ["12039400000001", "负值行", "-1"],
        ],
      })
    const map = await fetchOutboundByShortCode("2026-11")
    expect(map.get("1401068")).toBe(15) // 同短码两行累加
    expect(map.get("1203219")).toBe(3) // 负值丢弃
    expect(map.has("99999999999999")).toBe(false)
    expect(map.size).toBe(2)
  })

  it("桥失败时降级为空 Map，不抛错", async () => {
    mocks.get.mockRejectedValueOnce(new Error("bridge down"))
    await expect(fetchOutboundByShortCode("2026-11")).resolves.toEqual(new Map())
  })
})
