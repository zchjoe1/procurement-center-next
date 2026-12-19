import { describe, expect, it } from "vitest"

import {
  getHomeQualitySummary,
  getHomeQualitySummaryBaseline,
} from "./quality-data"

/**
 * 首页「本月亮点」快版 vs 全量基准的口径对账。
 *
 * 快版把 23 万行下推到 SQL 批级聚合（冷启 ~1s），旧版全量拉行 ~4s。
 * 两版必须逐字段一致——口径包括 stale 过滤、S 尾实验批剔除、batchKey
 * 派批归并、verdictOf 一票否决（conc 优先于 pass、fail 优先于 conc）、
 * 月度 batches 含 conc 而品类不含、品类归属取批次首行 sampleName。
 * 任何口径改动都必须先让这条测试绿，否则首页会与质量页对不上账。
 */
describe("getHomeQualitySummary 口径对账", () => {
  it("快版与全量基准逐字段一致", async () => {
    const baseline = await getHomeQualitySummaryBaseline()
    const fast = await getHomeQualitySummary()

    // fetchedAt 是各自调用时刻，不参与口径对账。
    expect({ ...fast, fetchedAt: "" }).toEqual({
      ...baseline,
      fetchedAt: "",
    })
  })
})
