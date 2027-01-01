// @vitest-environment node
import { describe, expect, it } from "vitest"

import type { PurchaseAnalysis } from "@/lib/purchase-analysis"

import { SUMMARY_KEY } from "@/components/blocks/data-grid-expansion-2/components/data"

import { toMethodLines } from "./adapters"

const WAN = 100 * 10000
const wan = (v: number) => Math.round(v * WAN)

/** 采购方式构成下钻：前 5 品类 +「其他 N 类」兜底，金额/上月/占比与父行对齐。 */
describe("toMethodLines 采购方式构成", () => {
  it("超过 5 个品类时合并「其他 N 类」，子行合计与父行一致", () => {
    const cur = [
      ["铁合金", 1200],
      ["不锈钢丝", 800],
      ["钢带", 300],
      ["钛系列", 200],
      ["矿石", 100],
      ["有色金属", 50],
      ["化工原料", 50],
    ] as const
    const prev = [
      ["铁合金", 1000],
      ["不锈钢丝", 700],
      ["钢带", 250],
      ["钛系列", 150],
      ["矿石", 80],
      ["有色金属", 40],
      ["化工原料", 40],
      ["旧品类", 100], // 仅上年出现、当期无金额，应由兜底行吸收
    ] as const

    const analysis = {
      trend: [{ key: "2026-01" }, { key: "2026-02" }],
      methods: [{ name: "邀请招标", share: 100 }],
      methodCategoryMonthly: {
        邀请招标: {
          "2026-01": cur.map(([name, v]) => ({ name, cents: wan(v) })),
          "2026-02": cur.map(([name, v]) => ({ name, cents: wan(v) })),
          "2025-01": prev.map(([name, v]) => ({ name, cents: wan(v) })),
          "2025-02": prev.map(([name, v]) => ({ name, cents: wan(v) })),
        },
      },
    } as unknown as PurchaseAnalysis

    const [line] = toMethodLines(analysis)
    expect(line.children).toHaveLength(6)
    expect(line.children.map((c) => c.label)).toContain("其他 2 类")

    const parent = line.values[SUMMARY_KEY]
    expect(parent.actual).toBe(5400)
    expect(parent.plan).toBe(4720)
    expect(
      line.children.reduce((sum, c) => sum + c.values[SUMMARY_KEY].actual, 0)
    ).toBe(parent.actual)
    expect(
      line.children.reduce((sum, c) => sum + (c.values[SUMMARY_KEY].plan ?? 0), 0)
    ).toBe(parent.plan)
    expect(line.children.reduce((sum, c) => sum + (c.share ?? 0), 0)).toBeCloseTo(100, 1)
    // 子行带真实上年同期，供同比列计算（不再恒显示「—」）
    expect(line.children[0].values[SUMMARY_KEY].plan).toBe(2000)
  })
})
