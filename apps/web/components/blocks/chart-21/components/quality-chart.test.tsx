import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  EMPTY_QUALITY_PAYLOAD,
  type QualityPayload,
} from "@/lib/quality-contract"

import { Chart } from "./chart"
import { reserveGap } from "./cashflow"

const payload: QualityPayload = {
  ...EMPTY_QUALITY_PAYLOAD,
  available: true,
  year: "2026",
  lastImported: "2026-11-28T09:39:16.677Z",
  openingRate: 90,
  months: [
    { key: "2026-10", batches: 174, pass: 165, fail: 9, rate: 94.8 },
    { key: "2026-11", batches: 219, pass: 207, fail: 12, rate: 94.5 },
  ],
  kpi: {
    scopeLabel: "2026 全年",
    samples: 13927,
    batches: 2401,
    pass: 2214,
    fail: 187,
    unknown: 0,
    rate: 92.2,
  },
  breakdown: {
    inflows: [
      { key: "carbon", label: "碳钢盘条", amount: 816, batches: 850, rate: 96.0 },
      { key: "empty-0", label: "—", amount: 0 },
      { key: "empty-1", label: "—", amount: 0 },
    ],
    outflows: [
      { key: "reason:As", label: "As", amount: 33 },
      { key: "empty-0", label: "—", amount: 0 },
      { key: "empty-1", label: "—", amount: 0 },
    ],
  },
}

describe("质量分析图表的真实数据", () => {
  it("服务端渲染真实月份、合格率与构成，不出现演示数值", () => {
    const html = renderToString(<Chart data={payload} />)
    expect(html).toContain("2026年10月")
    expect(html).toContain("2026年11月")
    // 主指标按所选区间累计：372 合格 / (372+21) = 94.7%，标签跟时间范围联动。
    // 不再是最后一月单月率（94.5%）——避免把期末单月冒充区间/年度合格率。
    expect(html).toContain("94.7%")
    expect(html).toContain("近 12 个月合格率")
    expect(html).not.toContain("期末合格率")
    expect(html).not.toContain("检验合格率")
    expect(html).not.toContain("更新于")
    expect(html).not.toContain("11-28 17:39")
    expect(html).toContain("碳钢盘条")
    // 构成区左栏按材料类别合格率展示，不是合格批次数。
    expect(html).toContain("材料类别合格率")
    expect(html).toContain("96.0%")
    expect(html).toContain("850 批")
    expect(html).toContain("不合格原因")
    expect(html).toContain("As")
    // 不合格原因按失败项逐条计数，单位是「项」，不能冒充批数。
    expect(html).toContain("33 项")
    expect(html).not.toContain("33 批")
    expect(html).not.toContain("1,062,440")
  })

  it("取数失败只显示失败态，不回落演示数据", () => {
    const html = renderToString(<Chart data={EMPTY_QUALITY_PAYLOAD} />)
    expect(html).toContain("数据加载失败")
    expect(html).not.toContain("94.5%")
  })

  it("最低点与目标的距离带正确符号", () => {
    expect(reserveGap(-20.4)).toBe("−20.4pp 低于目标")
    expect(reserveGap(3.2)).toBe("+3.2pp 高于目标")
    expect(reserveGap(0)).toBe("达到目标")
  })
})
