// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/db", () => ({
  prisma: { $queryRawUnsafe: vi.fn() },
}))

import { prisma } from "@/lib/db"
import {
  getPlanActuals,
  invalidatePlanActuals,
  staticPlanActuals,
} from "./plan-actuals-live"

const queryMock = prisma.$queryRawUnsafe as unknown as ReturnType<typeof vi.fn>

const liveRows = [
  { y: "2026", mc: "12010100000001", cents: 19536263500, last_date: "2026-12-30" },
  { y: "2026", mc: "13020100000001", cents: 1542896600, last_date: "2026-12-28" },
  { y: "2026", mc: "19030100000001", cents: 3343564900, last_date: "2026-12-31" },
  { y: "2026", mc: "99001100000001", cents: 12000000, last_date: "2026-12-20" },
]

let warnSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  invalidatePlanActuals()
  queryMock.mockReset().mockResolvedValue(liveRows)
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
})

afterEach(() => {
  invalidatePlanActuals()
  warnSpy.mockRestore()
})

describe("计划页实际采购实时汇总", () => {
  it("按 NC 编码归并到计划页旧分类，计算总额、别名与截止开票日", async () => {
    const actuals = await getPlanActuals()
    expect(queryMock).toHaveBeenCalledTimes(1)
    expect(queryMock.mock.calls[0][0]).toContain("FROM purchase_invoice")
    expect(queryMock.mock.calls[0][1]).toBe("2026")

    expect(actuals.totalByYear[2026]).toBe(195362635 + 15428966 + 33435649 + 120000)
    expect(actuals.byCategoryByYear[2026]["盘元"]).toBe(195362635)
    expect(actuals.byCategoryByYear[2026]["有色"]).toBe(15428966)
    expect(actuals.byCategoryByYear[2026]["有色焊丝"]).toBe(15428966)
    expect(actuals.byCategoryByYear[2026]["包装"]).toBe(33435649)
    expect(actuals.byCategoryByYear[2026]["维修保障"]).toBe(120000)
    expect(actuals.throughByYear[2026]).toBe("2026-12-31")
    // 历史已结算年份不随实时查询改变
    expect(actuals.totalByYear[2025]).toBe(staticPlanActuals().totalByYear[2025])
    expect(actuals.byCategoryByYear[2024]).toEqual(staticPlanActuals().byCategoryByYear[2024])
  })

  it("5 分钟缓存命中；发票同步后 invalidatePlanActuals 立即重查", async () => {
    await getPlanActuals()
    await getPlanActuals()
    expect(queryMock).toHaveBeenCalledTimes(1)

    invalidatePlanActuals()
    await getPlanActuals()
    expect(queryMock).toHaveBeenCalledTimes(2)
  })

  it("查询异常时回退静态数据并告警，不阻塞页面", async () => {
    queryMock.mockRejectedValue(new Error("db busy"))
    const actuals = await getPlanActuals()
    expect(actuals).toEqual(staticPlanActuals())
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("实时实际采购汇总失败"),
      expect.anything()
    )
  })
})
