import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { toCategoryPeriods } from "@/features/purchase-analysis/adapters"
import type { PurchaseAnalysis } from "@/lib/purchase-analysis"

import type { CategoryPeriodsData } from "./data"

import { Chart } from "./chart"

/** 形状与 toCategoryPeriods 的返回一致：期间是「近 N 月」，金额单位是万元。 */
const realData: CategoryPeriodsData = {
  periods: [
    {
      value: "12m",
      label: "近 12 月",
      caption: "最近 12 个月",
      previous: "前 12 个月",
    },
    {
      value: "6m",
      label: "近 6 月",
      caption: "最近 6 个月",
      previous: "前 6 个月",
    },
    {
      value: "3m",
      label: "近 3 月",
      caption: "最近 3 个月",
      previous: "前 3 个月",
    },
  ],
  inflows: {
    "12m": {
      total: 12500,
      previousTotal: 11000,
      totalTons: 66465,
      sources: [
        { key: "lead", name: "钢材", amount: 5200, previous: 4600, tons: 52000 },
        { key: "second", name: "轴承", amount: 3100, previous: 2900, tons: 8465 },
        { key: "third", name: "电缆", amount: 1800, previous: 1600, tons: 6000 },
      ],
    },
    "6m": {
      total: 6200,
      previousTotal: 5800,
      sources: [
        { key: "lead", name: "钢板", amount: 2600, previous: 2400 },
        { key: "second", name: "轴承", amount: 1500, previous: 1400 },
        { key: "third", name: "电缆", amount: 900, previous: 850 },
      ],
    },
    "3m": {
      total: 3100,
      previousTotal: 2900,
      sources: [
        { key: "lead", name: "钢板", amount: 1300, previous: 1200 },
        { key: "second", name: "轴承", amount: 750, previous: 700 },
        { key: "third", name: "电缆", amount: 450, previous: 420 },
      ],
    },
  },
}

describe("chart-27 采购品类构成", () => {
  it("传入真数据时首帧显示真实品类名与金额，不回落 demo", () => {
    const html = renderToString(<Chart data={realData} />)

    // 真实品类与金额来自 adapter 形状的数据，首帧就在明细表里。
    expect(html).toContain("钢材")
    expect(html).toContain("轴承")
    expect(html).toContain("电缆")
    expect(html).toContain("5,200")
    expect(html).toContain("3,100")
    expect(html).toContain("采购额（万元）")
    expect(html).toContain("数量（吨）")
    expect(html).toContain("52,000")
    expect(html).toContain("8,465")
    expect(html).toContain("占比")
    expect(html).toContain("较上期")
    expect(html).toContain("合计")
    expect(html).toContain("12,500")
    expect(html).toContain("66,465")
    expect(html).toContain("单位：万元")

    // 期间切换用 adapter 的 label，不是 7D/30D/90D。
    expect(html).toContain("近 12 月")
    expect(html).toContain("近 6 月")
    expect(html).toContain("近 3 月")
    expect(html).not.toContain("30天")
    expect(html).not.toContain("90天")

    // demo 的浏览器分类名不能混进真数据卡片。
    expect(html).not.toContain("Chrome")
    expect(html).not.toContain("Safari")
    expect(html).not.toContain("品类一")
    expect(html).not.toContain("Browser Usage")
  })

  it("计划模式（amountColumns）整页文案切到计划/实际口径，不残留采购额/较上期", () => {
    const html = renderToString(<Chart data={realData} amountColumns compactHeader />)
    expect(html).toContain("采购品类计划构成")
    expect(html).toContain("计划金额")
    expect(html).toContain("较实际")
    expect(html).toContain("对比实际")
    expect(html).not.toContain("采购额")
    expect(html).not.toContain("较上期")
    expect(html).not.toContain("数量（吨）")
  })

  it("不传 data 时保留原 demo 数据，其它调用方不受影响", () => {
    const html = renderToString(<Chart />)
    expect(html).toContain("采购品类构成")
    expect(html).toContain("品类一")
    expect(html).toContain("品类二")
    expect(html).not.toContain("钢材")
    expect(html).not.toContain("近 12 月")
    expect(html).not.toContain("数量（吨）")
  })

  it("Top10 品类进明细表，total 与圈同口径时占比合计约 100%", () => {
    // 10 个品类（含老板点名的化工原料/有色金属），金额单位万元，合计 100。
    const names = [
      "碳钢盘条",
      "铁合金",
      "不锈钢丝",
      "钢带",
      "加工原材料",
      "矿石",
      "包装材料",
      "钛系列",
      "化工原料",
      "有色金属",
    ]
    const amounts = [40, 25, 15, 10, 3, 2, 2, 1, 1, 1]
    const analysis = {
      year: "2026",
      trend: [
        { key: "2026-01", label: "1月", amount: 100, net: 100, tax: 0, rows: 8 },
      ],
      trendPrev: [],
      categoryTrend: {
        "2026-01": names.map((name, index) => ({
          name,
          cents: amounts[index] * 100 * 10000,
        })),
      },
      categoryTrendPrev: {},
    } as unknown as PurchaseAnalysis

    const data = toCategoryPeriods(analysis)
    const inflow = data.inflows["12m"]
    // 老项目 ptCatTop 口径：最多 10 类，按金额降序。
    expect(inflow.sources.length).toBeLessThanOrEqual(10)
    expect(inflow.sources.map((source) => source.name)).toEqual(names)
    // 老板点名的两个品类必须出现在结果里，且排在真实金额对应的位次。
    expect(inflow.sources.map((source) => source.name)).toContain("化工原料")
    expect(inflow.sources.map((source) => source.name)).toContain("有色金属")
    expect(inflow.sources.map((source) => source.key)).toEqual(
      names.map((_, index) => `source-${index}`)
    )
    const dataShare = inflow.sources.reduce(
      (acc, source) => acc + source.amount / inflow.total,
      0
    )
    expect(dataShare).toBeCloseTo(1, 6)

    const html = renderToString(<Chart data={data} />)
    for (const name of names) expect(html).toContain(name)
    // 表格中每行的占比文本：来自 Progress 的 aria-label「品类名, 40.0%」。
    const shares = [...html.matchAll(/aria-label="[^"]*,\s*([\d.]+)%"/g)].map(
      (match) => Number(match[1])
    )
    expect(shares).toHaveLength(names.length)
    expect(shares.reduce((acc, share) => acc + share, 0)).toBeCloseTo(100, 1)
  })

  it("按老项目 ptCatTop：排除其他/未分类后只取金额前 10，中心与圈同口径", () => {
    // 13 类：3 个杂项桶金额最高（若不先 filter 就会挤掉真实品类），10 个真实品类。
    const real = [
      ["钢材", 50],
      ["轴承", 40],
      ["电缆", 30],
      ["钢板", 20],
      ["矿石", 15],
      ["包装材料", 10],
      ["钛系列", 5],
      ["加工原材料", 2],
      ["化工原料", 1],
      ["有色金属", 1],
    ] as const
    const buckets = [
      ["其他", 99],
      ["其它", 98],
      ["未分类", 97],
    ] as const
    const all = [...buckets, ...real]
    const topTotal = real.reduce((acc, [, amount]) => acc + amount, 0) // 174
    const fullTotal = all.reduce((acc, [, amount]) => acc + amount, 0) // 468
    const cents = (amount: number) => amount * 100 * 10000

    const analysis = {
      year: "2026",
      trend: [
        // 全品类总额（468）故意与 Top10 合计（174）不同：若 total 仍取全品类，下面断言会挂。
        {
          key: "2026-01",
          label: "1月",
          amount: fullTotal,
          net: fullTotal,
          tax: 0,
          rows: all.length,
        },
      ],
      // 去年同月（key 的月份 01 要能匹配上），否则 previousTotal 无从对齐。
      trendPrev: [
        {
          key: "2025-01",
          label: "1月",
          amount: fullTotal,
          net: fullTotal,
          tax: 0,
          rows: all.length,
        },
      ],
      categoryTrend: {
        "2026-01": all.map(([name, amount]) => ({ name, cents: cents(amount) })),
      },
      categoryTrendPrev: {
        // 去年同月：每个真实品类少 1 万，杂项桶给很大的数（若被误算进去会暴露）。
        "2025-01": all.map(([name, amount]) => ({
          name,
          cents: cents(
            real.some(([r]) => r === name) ? amount - 1 : 999
          ),
        })),
      },
    } as unknown as PurchaseAnalysis

    const inflow = toCategoryPeriods(analysis).inflows["12m"]
    expect(inflow.sources.map((source) => source.name)).toEqual(
      real.map(([name]) => name)
    )
    expect(inflow.sources).toHaveLength(10)
    expect(inflow.sources.map((source) => source.key)).toEqual(
      real.map((_, index) => `source-${index}`)
    )
    for (const [bucket] of buckets) {
      expect(inflow.sources.map((source) => source.name)).not.toContain(bucket)
    }
    // 中心总额 = Top10 合计，不是全品类 468；去年同月同理只数这 10 类。
    expect(inflow.total).toBe(topTotal)
    expect(inflow.previousTotal).toBe(topTotal - real.length)
    const dataShare = inflow.sources.reduce(
      (acc, source) => acc + source.amount / inflow.total,
      0
    )
    expect(dataShare).toBeCloseTo(1, 6)
  })

  it("品类吨数按期间累加，Top10 之外的品类并入「其他 N 类」吨数", () => {
    const names = Array.from({ length: 11 }, (_, i) => `品类${i + 1}`)
    const rows = () =>
      names.map((name, i) => ({
        name,
        cents: (20 - i) * 100 * 10000,
        tons: i === 0 ? 1000.4 : i === 10 ? 2.4 : 10,
      }))
    const analysis = {
      year: "2026",
      trend: [
        { key: "2026-01", label: "1月", amount: 100, net: 100, tax: 0, rows: 11 },
        { key: "2026-02", label: "2月", amount: 100, net: 100, tax: 0, rows: 11 },
      ],
      trendPrev: [],
      categoryTrend: { "2026-01": rows(), "2026-02": rows() },
      categoryTrendPrev: {},
    } as unknown as PurchaseAnalysis

    const inflow = toCategoryPeriods(analysis).inflows["12m"]
    expect(inflow.sources).toHaveLength(11)
    expect(inflow.sources[0].tons).toBe(2001)
    expect(inflow.sources[10]).toMatchObject({ name: "其他 1 类", tons: 5 })
    expect(inflow.sources[10].key).toBe("source-other")
    expect(inflow.totalTons).toBe(
      inflow.sources.reduce((acc, source) => acc + source.tons, 0)
    )
    const html = renderToString(<Chart data={toCategoryPeriods(analysis)} />)
    expect(html).toContain("数量（吨）")
    expect(html).toContain("2,001")
  })
})
