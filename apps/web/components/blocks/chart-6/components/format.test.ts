import { describe, expect, it } from "vitest"

import { formatAxis, thinTicks } from "./format"

describe("formatAxis（万元口径）", () => {
  it("上亿后进一位显示「亿」，不再出现「1.3万万」", () => {
    expect(formatAxis("revenue", 10000, "万元")).toBe("1亿")
    expect(formatAxis("revenue", 13000, "万元")).toBe("1.3亿")
    expect(formatAxis("revenue", 24500, "万元")).toBe("2.5亿")
  })

  it("万元以下保持「万」，美元与其它指标口径不变", () => {
    expect(formatAxis("revenue", 800, "万元")).toBe("800万")
    expect(formatAxis("revenue", 0, "万元")).toBe("0万")
    expect(formatAxis("revenue", 1200, "$")).toBe("$1200")
    expect(formatAxis("latency", 2400, "万元")).toBe("2400")
  })
})

describe("thinTicks（月标签抽稀）", () => {
  const months = Array.from({ length: 12 }, (_, i) => i + 1)

  it("窄屏（≈290px 绘图区）从最新一月往前等间隔取，保留 12 月", () => {
    expect(thinTicks(months, 300)).toEqual([2, 4, 6, 8, 10, 12])
    expect(thinTicks(months, 100)).toEqual([4, 8, 12])
  })

  it("宽度够时原样全显", () => {
    expect(thinTicks(months, 500)).toEqual(months)
  })

  it("单点 / 零宽不抽稀", () => {
    expect(thinTicks([1], 100)).toEqual([1])
    expect(thinTicks(months, 0)).toEqual(months)
  })
})
