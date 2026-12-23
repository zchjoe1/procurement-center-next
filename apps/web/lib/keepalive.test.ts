// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getQualityOverview: vi.fn(),
  getPurchaseAnalysis: vi.fn(),
  getStarMapData: vi.fn(),
  getHomeKpi: vi.fn(),
  getHomeProcurementTrend: vi.fn(),
  getHomeStockTrend: vi.fn(),
  getHomeKpiTrend: vi.fn(),
}))

vi.mock("./quality-data", () => ({ getQualityOverview: mocks.getQualityOverview }))
vi.mock("./purchase-analysis", () => ({
  getPurchaseAnalysis: mocks.getPurchaseAnalysis,
}))
vi.mock("./star-map", () => ({ getStarMapData: mocks.getStarMapData }))
vi.mock("./home-kpi", () => ({ getHomeKpi: mocks.getHomeKpi }))
vi.mock("./home-procurement-trend", () => ({
  getHomeProcurementTrend: mocks.getHomeProcurementTrend,
}))
vi.mock("./home-stock-trend", () => ({
  getHomeStockTrend: mocks.getHomeStockTrend,
}))
vi.mock("./home-kpi-trend", () => ({
  getHomeKpiTrend: mocks.getHomeKpiTrend,
}))

import { warmDecisionCaches } from "./keepalive"

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getQualityOverview.mockResolvedValue({})
  mocks.getPurchaseAnalysis.mockResolvedValue({})
  mocks.getStarMapData.mockResolvedValue({})
  mocks.getHomeKpi.mockResolvedValue({})
  mocks.getHomeProcurementTrend.mockResolvedValue({})
  mocks.getHomeStockTrend.mockResolvedValue({})
  mocks.getHomeKpiTrend.mockResolvedValue({})
})

describe("warmDecisionCaches", () => {
  it("七项缓存（决策三项 + 首页四项）全部预热成功", async () => {
    const result = await warmDecisionCaches()
    expect(result.ok).toBe(true)
    expect(result.message).toContain("已预热 7 项缓存")
    expect(mocks.getQualityOverview).toHaveBeenCalledTimes(1)
    expect(mocks.getPurchaseAnalysis).toHaveBeenCalledTimes(1)
    expect(mocks.getStarMapData).toHaveBeenCalledTimes(1)
    expect(mocks.getHomeKpi).toHaveBeenCalledTimes(1)
    expect(mocks.getHomeProcurementTrend).toHaveBeenCalledTimes(1)
    expect(mocks.getHomeStockTrend).toHaveBeenCalledTimes(1)
    expect(mocks.getHomeKpiTrend).toHaveBeenCalledTimes(1)
  })

  it("单项失败不中断其余预热，返回 ok=false 供调度器落状态", async () => {
    mocks.getPurchaseAnalysis.mockRejectedValue(new Error("db busy"))
    const result = await warmDecisionCaches()
    expect(result.ok).toBe(false)
    expect(result.message).toContain("采购分析")
    expect(mocks.getStarMapData).toHaveBeenCalledTimes(1)
    expect(mocks.getHomeKpi).toHaveBeenCalledTimes(1)
  })
})
