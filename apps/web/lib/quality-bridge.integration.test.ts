import { describe, expect, it } from "vitest"

import { getQualityOverview } from "./quality-data"

describe("桥真实取数临时验收", () => {
  it(
    "红线与字段",
    async () => {
      const payload = await getQualityOverview()
      console.log(
        "BRIDGE_RESULT",
        JSON.stringify({
          year: payload.year,
          kpi: payload.kpi,
          months: payload.months.length,
          batchTotal: payload.batchTotal,
          redline: payload.redline,
          firstBatch: payload.batches[0],
          breakdown: payload.breakdown,
        })
      )
      expect(payload.available).toBe(true)
      expect(payload.redline.matched).toBe(true)
      // 在检批次不进合格率分母，红线只与已判定批次数比。
      expect(payload.kpi.batches).toBe(payload.judgedTotal ?? payload.batchTotal)
    },
    300_000
  )
})
