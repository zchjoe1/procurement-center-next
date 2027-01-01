// @vitest-environment node
import { describe, expect, it } from "vitest"

import {
  DATA_HEALTH_TH,
  evaluateDataHealth,
  type HealthCurrent,
  type HealthPrev,
} from "./data-health"

function current(overrides: Partial<HealthCurrent> = {}): HealthCurrent {
  return {
    productAlerts: 10,
    materialAlerts: 12,
    todayBatches: 6,
    recentBatches: 0,
    avgBatches: 5,
    staleRows: 0,
    totalQualityRows: 1000,
    productRows: 1900,
    rawRows: 500,
    dbBytes: 250 * 1024 ** 2,
    ...overrides,
  }
}

function prev(overrides: Partial<HealthPrev> = {}): HealthPrev {
  return {
    date: "2026-12-18",
    productAlerts: 10,
    materialAlerts: 12,
    productRows: 1900,
    rawRows: 500,
    dbBytes: 250 * 1024 ** 2,
    ...overrides,
  }
}

describe("数据健康巡检断言", () => {
  it("平稳数据且无基线：不产生偏离，note 为正常摘要", () => {
    const { deviations, note, checks } = evaluateDataHealth(current(), null)
    expect(checks).toHaveLength(6)
    expect(deviations).toEqual([])
    expect(note).toContain("巡检正常")
  })

  it("预警数日环比：绝对量 ≥5 且比例 >50% 才偏离", () => {
    // 10 → 16：+6 条 ≥5 且 +60% >50% ⇒ 偏离
    const hot = evaluateDataHealth(current({ productAlerts: 16 }), prev())
    expect(hot.deviations.map((c) => c.key)).toContain("productAlerts")
    // 10 → 14：+4 条 <5 ⇒ 不偏离
    const small = evaluateDataHealth(current({ productAlerts: 14 }), prev())
    expect(small.deviations.map((c) => c.key)).not.toContain("productAlerts")
    // 原材料 12 → 6：-6 条 ≥5 且 -50% 边界不算（需 >50%）
    const edge = evaluateDataHealth(current({ materialAlerts: 6 }), prev())
    expect(edge.deviations.map((c) => c.key)).not.toContain("materialAlerts")
  })

  it("当日检测批次：低于均值一半且少 ≥10 批，或高于两倍且多 ≥20 批", () => {
    const drop = evaluateDataHealth(
      current({ todayBatches: 0, avgBatches: 12 }),
      prev()
    )
    expect(drop.deviations.map((c) => c.key)).toContain("qualityToday")

    const spike = evaluateDataHealth(
      current({ todayBatches: 45, avgBatches: 12 }),
      prev()
    )
    expect(spike.deviations.map((c) => c.key)).toContain("qualityToday")

    const normal = evaluateDataHealth(
      current({ todayBatches: 8, avgBatches: 12 }),
      prev()
    )
    expect(normal.deviations.map((c) => c.key)).not.toContain("qualityToday")
  })

  it("休市日（当日 0 批但近 3 天有检测）不报偏离；连续 3 天无检测仍报", () => {
    const holiday = evaluateDataHealth(
      current({ todayBatches: 0, recentBatches: 12, avgBatches: 21.5 }),
      prev()
    )
    expect(holiday.deviations.map((c) => c.key)).not.toContain("qualityToday")
    expect(holiday.checks.find((c) => c.key === "qualityToday")?.brief).toContain("休市")

    const outage = evaluateDataHealth(
      current({ todayBatches: 0, recentBatches: 0, avgBatches: 21.5 }),
      prev()
    )
    expect(outage.deviations.map((c) => c.key)).toContain("qualityToday")
  })

  it("隔离行占比 >5% 偏离", () => {
    const dev = evaluateDataHealth(current({ staleRows: 60, totalQualityRows: 1000 }), prev())
    expect(dev.deviations.map((c) => c.key)).toContain("staleRatio")
    const ok = evaluateDataHealth(current({ staleRows: 50, totalQualityRows: 1000 }), prev())
    expect(ok.deviations.map((c) => c.key)).not.toContain("staleRatio")
  })

  it("主表行数：空表必偏离；相对前次变动 >30% 且 ≥50 行偏离", () => {
    const empty = evaluateDataHealth(current({ productRows: 0 }), null)
    expect(empty.deviations.map((c) => c.key)).toContain("rows")

    const shrink = evaluateDataHealth(current({ rawRows: 300 }), prev())
    expect(shrink.deviations.map((c) => c.key)).toContain("rows")

    const mild = evaluateDataHealth(current({ rawRows: 470 }), prev())
    expect(mild.deviations.map((c) => c.key)).not.toContain("rows")
  })

  it("库大小：超过 2GiB 或日增 >50% 偏离", () => {
    const huge = evaluateDataHealth(
      current({ dbBytes: DATA_HEALTH_TH.dbBytesMax + 1 }),
      prev()
    )
    expect(huge.deviations.map((c) => c.key)).toContain("dbBytes")

    const grow = evaluateDataHealth(
      current({ dbBytes: 400 * 1024 ** 2 }),
      prev({ dbBytes: 250 * 1024 ** 2 })
    )
    expect(grow.deviations.map((c) => c.key)).toContain("dbBytes")
  })

  it("note 只放业务摘要且不超过 80 字", () => {
    const { note } = evaluateDataHealth(
      current({
        productAlerts: 99,
        materialAlerts: 99,
        todayBatches: 0,
        avgBatches: 50,
        staleRows: 500,
        totalQualityRows: 1000,
        productRows: 0,
        rawRows: 0,
        dbBytes: 3 * 1024 ** 3,
      }),
      prev()
    )
    expect(Array.from(note).length).toBeLessThanOrEqual(80)
    expect(note).toContain("偏离")
  })
})
