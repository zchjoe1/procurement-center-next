// @vitest-environment node
import { describe, expect, it } from "vitest"

import { pickYear } from "./snapshot"

/** 默认年份只从「有已判定批次」的年份里选，跨年首月不能切到空年。 */
describe("质量默认年份 pickYear", () => {
  const current = String(new Date().getFullYear())
  const prev = String(Number(current) - 1)

  it("当前年有已判定批次时选当前年", () => {
    expect(pickYear(["2024", prev, current])).toBe(current)
  })

  it("跨年首月当前年尚无已判定批次时回退到最近一个有效年", () => {
    expect(pickYear(["2024", prev])).toBe(prev)
  })

  it("无有效年份时返回空串", () => {
    expect(pickYear([])).toBe("")
  })
})
