import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * 价格趋势取数口径测试：纯函数夹具（不碰库）+ 缓存/盯盘写操作（mock prisma）。
 *
 * 钉住：① 基期 = 上一完整自然年均价 100、按当期采购额加权；② 锚定最近完整月、
 * 样本需基期有价且 ≥2 个月；③ 环比/同比/同比涨幅 pp 与连扩连收文案；
 * ④ 季度桶剔除未完整季度；⑤ 品类筛选只管综合/盯盘/下钻，品类卡恒全量；
 * ⑥ 含税/不含税口径；⑦ 盯盘默认 Top8 / 自定义清单顺序与缺席过滤 / 分位；
 * ⑧ 下钻近 12 月量价与同比；⑨ 原始行缓存 5 分钟 + 失效重查。
 */
const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  settingFind: vi.fn(),
  settingUpsert: vi.fn(),
  settingDeleteMany: vi.fn(),
}))

vi.mock("./db", () => ({
  prisma: {
    $queryRawUnsafe: mocks.queryRaw,
    appSetting: {
      findUnique: mocks.settingFind,
      upsert: mocks.settingUpsert,
      deleteMany: mocks.settingDeleteMany,
    },
  },
}))

import {
  addWatchMaterial,
  buildPriceTrend,
  getPriceDrill,
  getPriceTrend,
  getSavedWatchlist,
  invalidatePriceTrend,
  PRICE_WATCH_KEY,
  removeWatchMaterial,
  resetWatchlist,
  type PriceRawRow,
} from "./price-trend"

/** 单行：totalPerTon / netPerTon 是含税 / 不含税单价（元/吨），金额按 分 存。 */
function mk(
  ym: string,
  mat: string,
  p2: string,
  qty: number,
  totalPerTon: number,
  netPerTon = totalPerTon * 0.9
): PriceRawRow {
  return {
    ym,
    mat,
    p2,
    qty,
    total: Math.round(qty * totalPerTon * 100),
    net: Math.round(qty * netPerTon * 100),
  }
}

function monthsOfYear(year: string, fill: (ym: string) => PriceRawRow[]): PriceRawRow[] {
  const out: PriceRawRow[] = []
  for (let m = 1; m <= 12; m++) {
    out.push(...fill(`${year}-${String(m).padStart(2, "0")}`))
  }
  return out
}

/** 月初 + i 个月（i=0 是当年 1 月；负值往前推）。 */
function ymOffset(anchor: string, deltaMonths: number): string {
  const y = Number(anchor.slice(0, 4))
  const m = Number(anchor.slice(5, 7))
  return new Date(Date.UTC(y, m - 1 + deltaMonths, 1)).toISOString().slice(0, 7)
}

describe("buildPriceTrend 基础口径", () => {
  const fixture = (): PriceRawRow[] => {
    const rows: PriceRawRow[] = []
    // A 钢材：2025 年 100 元 → 基期 100；2026 年 110 元 → 指数 110
    // B 有色：2025 年 200 元；2026 年 180 元 → 指数 90
    // C 钢材：只在 2025 年有成交（进样本与去年线，不进今年指数）
    rows.push(
      ...monthsOfYear("2025", (ym) => [
        mk(ym, "A料", "12", 10, 100),
        mk(ym, "B料", "13", 10, 200),
        mk(ym, "C料", "12", 5, 50),
      ])
    )
    for (let m = 1; m <= 8; m++) {
      const ym = `2026-${String(m).padStart(2, "0")}`
      rows.push(mk(ym, "A料", "12", 10, 110))
      rows.push(mk(ym, "B料", "13", 10, 180))
    }
    // D：2026 才有，无基期 → 不进样本；E：2025 只有一个月 → 不进样本
    rows.push(mk("2026-05", "D料", "12", 10, 100))
    rows.push(mk("2025-03", "E料", "12", 10, 100))
    return rows
  }

  it("基期 100、按当期采购额加权，样本只收基期有价且 ≥2 个月的材料", () => {
    const d = buildPriceTrend(fixture(), { anchorYm: "2026-08" })!
    expect(d.sampleCount).toBe(3)
    expect(d.year).toBe("2026")
    expect(d.prevYear).toBe("2025")
    // 指数：A=110 权重 1100、B=90 权重 1800 → (110*1100 + 90*1800)/2900 = 97.586 → 97.6
    expect(d.composite.last).toBe(97.6)
    expect(d.composite.prevYearIndex).toBe(100)
    expect(d.composite.yoy).toBe(-2.4)
    expect(d.composite.mom).toBe(0)
    expect(d.composite.yoyDeltaPp).toBe(0)
    expect(d.composite.yoyTrendText).toBe("与上月持平")

    // 12 个月刻度：1–8 月有当年值，9–12 月为空；去年 12 个月都是 100
    expect(d.indexSeries).toHaveLength(12)
    expect(d.indexSeries[0]).toEqual({ label: "1月", cur: 97.6, prev: 100 })
    expect(d.indexSeries[7]).toEqual({ label: "8月", cur: 97.6, prev: 100 })
    expect(d.indexSeries.slice(8).every((p) => p.cur === null)).toBe(true)
    expect(d.indexSeries.every((p) => p.prev === 100)).toBe(true)
  })

  it("品类卡恒展示全部品类（按本期指数降序），与品类筛选无关", () => {
    const d = buildPriceTrend(fixture(), { anchorYm: "2026-08", cat: "钢材" })!
    // 品类筛选：综合指数只剩钢材的 A（110）与 C（今年无成交）
    expect(d.cat).toBe("钢材")
    expect(d.sampleCount).toBe(2)
    expect(d.composite.last).toBe(110)
    // 品类卡仍是全量：钢材 110 在前、有色金属 90 在后
    expect(d.categoriesAll).toEqual(["有色金属", "钢材"])
    expect(d.categoryRows.map((r) => r.name)).toEqual(["钢材", "有色金属"])
    expect(d.categoryRows.map((r) => r.value)).toEqual([110, 90])
    expect(d.categoryCount).toBe(2)
    // 全平（环比都是 0）时最强/最弱并列首项
    expect(d.strongest).toEqual({ name: "钢材", delta: 0 })
    expect(d.weakest).toEqual({ name: "钢材", delta: 0 })
    for (const row of d.categoryRows) {
      expect(row.bar).toBeGreaterThanOrEqual(0)
      expect(row.bar).toBeLessThanOrEqual(100)
      expect(row.base).toBeGreaterThan(0)
      expect(row.base).toBeLessThanOrEqual(100)
    }
    expect(d.categoryRows[0].bar).toBeGreaterThan(d.categoryRows[1].bar)
    // 绝对刻度：指数 110 在基期 100 右侧（条长于基期刻度），90 在左侧
    expect(d.categoryRows[0].bar).toBeGreaterThan(d.categoryRows[0].base)
    expect(d.categoryRows[1].bar).toBeLessThan(d.categoryRows[1].base)
    // 两组共用同一 base（基期刻度不按行变化）
    expect(d.categoryRows[0].base).toBe(d.categoryRows[1].base)
    // 盯盘只留筛选品类（C 在近 12 月窗口的 2025-09..12 仍有成交 → 按近期额排 A 后）
    expect(d.watch.rows.map((r) => r.name)).toEqual(["A料", "C料"])
    // 不存在的品类回退为全部品类
    const fallback = buildPriceTrend(fixture(), { anchorYm: "2026-08", cat: "不存在" })!
    expect(fallback.cat).toBe("")
    expect(fallback.sampleCount).toBe(3)
  })

  it("最强 / 最弱按本期指数环比挑", () => {
    const rows: PriceRawRow[] = []
    for (let m = 1; m <= 12; m++) {
      const ym = `2025-${String(m).padStart(2, "0")}`
      rows.push(mk(ym, "钢料", "12", 10, 100), mk(ym, "色料", "13", 10, 100))
    }
    for (let m = 1; m <= 7; m++) {
      const ym = `2026-${String(m).padStart(2, "0")}`
      rows.push(mk(ym, "钢料", "12", 10, 100), mk(ym, "色料", "13", 10, 100))
    }
    rows.push(mk("2026-08", "钢料", "12", 10, 110))
    rows.push(mk("2026-08", "色料", "13", 10, 90))
    const d = buildPriceTrend(rows, { anchorYm: "2026-08" })!
    expect(d.categoryRows.map((r) => [r.name, r.value, r.delta])).toEqual([
      ["钢材", 110, 10],
      ["有色金属", 90, -10],
    ])
    expect(d.strongest).toEqual({ name: "钢材", delta: 10 })
    expect(d.weakest).toEqual({ name: "有色金属", delta: -10 })
  })

  it("含税 / 不含税各走各的金额口径", () => {
    const rows: PriceRawRow[] = []
    for (let m = 1; m <= 12; m++) {
      const ym = `2025-${String(m).padStart(2, "0")}`
      rows.push(mk(ym, "T料", "12", 10, 113, 100))
    }
    for (let m = 1; m <= 8; m++) {
      const ym = `2026-${String(m).padStart(2, "0")}`
      rows.push(mk(ym, "T料", "12", 10, 120, 110))
    }
    const tax = buildPriceTrend(rows, { anchorYm: "2026-08", basis: "tax" })!
    const net = buildPriceTrend(rows, { anchorYm: "2026-08", basis: "net" })!
    expect(tax.basis).toBe("tax")
    expect(tax.composite.last).toBe(106.2) // 120 / 113 * 100
    expect(net.basis).toBe("net")
    expect(net.composite.last).toBe(110) // 110 / 100 * 100
    expect(tax.drills[0]?.currentPrice).toBe(120)
    expect(net.drills[0]?.currentPrice).toBe(110)
  })
})

describe("同比涨幅序列与文案", () => {
  it("逐月同比涨幅给足，pp 差与「连续 N 月扩大」按连涨月数算", () => {
    const rows: PriceRawRow[] = []
    rows.push(...monthsOfYear("2025", (ym) => [mk(ym, "X料", "12", 10, 100)]))
    const seq: [number, number][] = [
      [1, 101],
      [2, 102],
      [3, 104],
      [4, 105],
      [5, 107],
    ]
    for (const [m, price] of seq) {
      rows.push(mk(`2026-${String(m).padStart(2, "0")}`, "X料", "12", 10, price))
    }
    const d = buildPriceTrend(rows, { anchorYm: "2026-05" })!
    expect(d.composite.last).toBe(107)
    expect(d.composite.mom).toBe(1.9) // (107-105)/105
    expect(d.composite.yoy).toBe(7)
    expect(d.composite.yoyDeltaPp).toBe(2) // 7% - 5%
    expect(d.composite.yoyTrendText).toBe("连续 4 月扩大")
    expect(d.composite.indexSpark).toEqual([101, 102, 104, 105, 107])
    expect(d.composite.yoySpark).toEqual([1, 2, 4, 5, 7])
  })

  it("同比收窄与持平文案", () => {
    const rows: PriceRawRow[] = []
    rows.push(...monthsOfYear("2025", (ym) => [mk(ym, "Y料", "12", 10, 100)]))
    // 同比涨幅 6 → 5 → 3：连续 2 月收窄
    for (const [m, price] of [
      [1, 106],
      [2, 105],
      [3, 103],
    ] as [number, number][]) {
      rows.push(mk(`2026-${String(m).padStart(2, "0")}`, "Y料", "12", 10, price))
    }
    const d = buildPriceTrend(rows, { anchorYm: "2026-03" })!
    expect(d.composite.yoyTrendText).toBe("连续 2 月收窄")
    expect(d.composite.yoyDeltaPp).toBe(-2)

    // 仅 1 个月：没有上月可比 → 文案「—」、pp 为空
    const one = buildPriceTrend(rows, { anchorYm: "2026-01" })!
    expect(one.composite.yoyTrendText).toBe("—")
    expect(one.composite.yoyDeltaPp).toBeNull()
  })
})

describe("季度粒度", () => {
  it("只算已走完的季度（未完整季不纳入当年线），季均价按量加权", () => {
    const rows: PriceRawRow[] = []
    rows.push(...monthsOfYear("2025", (ym) => [mk(ym, "Q料", "12", 10, 100)]))
    // 2026：1–3 月 101/102/104 → Q1 加权 102.333；4–5 月 105/107 → Q2 106
    // 7 月 200 元在未完整 Q3（锚定 8 月，Q3 才走了 7 月）→ 必须被剔除
    const pts: [string, number][] = [
      ["2026-01", 101],
      ["2026-02", 102],
      ["2026-03", 104],
      ["2026-04", 105],
      ["2026-05", 107],
      ["2026-07", 200],
    ]
    for (const [ym, price] of pts) rows.push(mk(ym, "Q料", "12", 10, price))

    const d = buildPriceTrend(rows, { anchorYm: "2026-08", gran: "quarter" })!
    expect(d.gran).toBe("quarter")
    expect(d.indexSeries.map((p) => p.label)).toEqual(["Q1", "Q2", "Q3", "Q4"])
    expect(d.indexSeries.map((p) => p.cur)).toEqual([102.3, 106, null, null])
    expect(d.indexSeries.map((p) => p.prev)).toEqual([100, 100, 100, 100])
    expect(d.composite.last).toBe(106)
    expect(d.composite.mom).toBe(3.6) // (106 - 102.333)/102.333
    expect(d.composite.yoy).toBe(6)
    expect(d.composite.yoyDeltaPp).toBe(3.7) // 6% - 2.333%
    expect(d.composite.yoyTrendText).toBe("较上季扩大")
  })
})

describe("盯盘清单与下钻", () => {
  /** 60 个月逐月涨价 1 元：2021-09=100 … 2026-08=159。 */
  const sixty = (anchor: string, mat = "涨料"): PriceRawRow[] => {
    const rows: PriceRawRow[] = []
    for (let i = 0; i < 60; i++) {
      rows.push(mk(ymOffset(anchor, i - 59), mat, "12", 10, 100 + i))
    }
    return rows
  }

  it("默认清单 = 近期采购额 Top 8；自定义清单保序并过滤非样本材料", () => {
    const rows: PriceRawRow[] = []
    // W1..W10 近期采购额依次递减：单价相同，数量 10..1
    for (let i = 1; i <= 10; i++) {
      const mat = `W${i}料`
      for (let m = 1; m <= 12; m++) {
        rows.push(mk(`2025-${String(m).padStart(2, "0")}`, mat, "12", 11 - i, 100))
      }
      for (let m = 1; m <= 8; m++) {
        rows.push(mk(`2026-${String(m).padStart(2, "0")}`, mat, "12", 11 - i, 120))
      }
    }
    const def = buildPriceTrend(rows, { anchorYm: "2026-08" })!
    expect(def.watch.custom).toBe(false)
    expect(def.watch.rows).toHaveLength(8)
    expect(def.watch.rows.map((r) => r.name)).toEqual([
      "W1料",
      "W2料",
      "W3料",
      "W4料",
      "W5料",
      "W6料",
      "W7料",
      "W8料",
    ])
    expect(def.watch.candidates.map((c) => c.name)[0]).toBe("W1料")
    expect(def.watch.candidates).toHaveLength(10)

    const custom = buildPriceTrend(rows, {
      anchorYm: "2026-08",
      watchlist: ["W3料", "不存在料", "W1料", "W3料"],
    })!
    expect(custom.watch.custom).toBe(true)
    expect(custom.watch.rows.map((r) => r.name)).toEqual(["W3料", "W1料"])
    expect(custom.drills.map((d) => d.name)).toEqual(["W3料", "W1料"])

    // 品类筛选下自定义清单也要跟着过滤
    const mixed: PriceRawRow[] = []
    for (let m = 1; m <= 12; m++) {
      const ym = `2025-${String(m).padStart(2, "0")}`
      mixed.push(mk(ym, "S料", "12", 10, 100), mk(ym, "N料", "13", 10, 100))
    }
    for (let m = 1; m <= 8; m++) {
      const ym = `2026-${String(m).padStart(2, "0")}`
      mixed.push(mk(ym, "S料", "12", 10, 120), mk(ym, "N料", "13", 10, 90))
    }
    const filtered = buildPriceTrend(mixed, {
      anchorYm: "2026-08",
      cat: "有色金属",
      watchlist: ["S料", "N料"],
    })!
    expect(filtered.cat).toBe("有色金属")
    expect(filtered.watch.rows.map((r) => r.name)).toEqual(["N料"])
    expect(filtered.drills.map((d) => d.name)).toEqual(["N料"])
  })

  it("当前价/环比/同比/历史分位（60 个月逐月涨 1 元）", () => {
    const d = buildPriceTrend(sixty("2026-08"), { anchorYm: "2026-08" })!
    const row = d.watch.rows[0]
    expect(row.name).toBe("涨料")
    expect(row.category).toBe("钢材")
    expect(row.price).toBe(159)
    expect(row.mom).toBe(0.6) // 159 vs 158
    expect(row.yoy).toBe(8.2) // 159 vs 2025-08 = 147
    expect(row.pct).toBe(100) // 60 个月里最高
    // 2025 年（140..151）均价 145.5 → 指数 159/145.5*100
    expect(d.composite.last).toBe(109.3)
    // 下钻：每种盯盘材料各一份，默认第一条就是「涨料」
    expect(d.drills).toHaveLength(1)
    const drill = d.drills[0]
    expect(drill.currentPrice).toBe(159)
    expect(drill.yoy).toBe(8.2)
    expect(drill.points).toHaveLength(12)
    expect(drill.points[0].label).toBe("9月")
    expect(drill.points[11].label).toBe("8月")
    expect(drill.qty12).toBe(120)
    expect(drill.range).toEqual([148, 159])
  })

  it("历史点位不足 6 个时不给分位；去年同月缺数据时同比为空", () => {
    const rows: PriceRawRow[] = []
    // 只有 3 个月价格（2025-12 起）→ 分位 null；2025-08 无行 → 同比 null
    for (const ym of ["2025-12", "2026-01", "2026-08"]) {
      rows.push(mk(ym, "新料", "12", 10, 100))
    }
    // 2025 年还缺基期：再补 2025-02..03 两个月的另一材料凑数，新料自身已有 3 个
    const d = buildPriceTrend(rows, { anchorYm: "2026-08" })!
    const row = d.watch.rows.find((r) => r.name === "新料")
    expect(row).toBeDefined()
    expect(row?.pct).toBeNull()
    expect(row?.yoy).toBeNull()
  })

  it("下钻：近 12 月量价、同比对比前 12 个月、价格区间", () => {
    const rows: PriceRawRow[] = []
    // 2024-09 .. 2025-08：100 元/吨；2025-09 .. 2026-07：110；2026-08：120
    for (let i = 0; i < 12; i++) {
      rows.push(mk(ymOffset("2026-08", -(23 - i)), "钻料", "12", 10, 100))
    }
    for (let i = 0; i < 11; i++) {
      rows.push(mk(ymOffset("2026-08", -(11 - i)), "钻料", "12", 10, 110))
    }
    rows.push(mk("2026-08", "钻料", "12", 10, 120))

    const d = buildPriceTrend(rows, {
      anchorYm: "2026-08",
    })!
    const drill = d.drills[0]!
    expect(drill.name).toBe("钻料")
    expect(drill.points.map((p) => p.price)).toEqual([
      110, 110, 110, 110, 110, 110, 110, 110, 110, 110, 110, 120,
    ])
    expect(drill.currentPrice).toBe(120)
    expect(drill.mom).toBe(9.1) // 120 vs 110
    expect(drill.qty12).toBe(120)
    expect(drill.qtyYoy).toBe(0)
    expect(drill.amount12Wan).toBe(1) // 13300 元 = 1.33 万 → 四舍五入 1
    expect(drill.amountYoy).toBe(10.8) // 13300 vs 12000
    expect(drill.range).toEqual([110, 120])
  })
})

describe("getPriceTrend 取数与缓存", () => {
  const rawRows = (): PriceRawRow[] => [
    ...monthsOfYear("2025", (ym) => [mk(ym, "A料", "12", 10, 100)]),
    ...Array.from({ length: 8 }, (_, i) =>
      mk(`2026-${String(i + 1).padStart(2, "0")}`, "A料", "12", 10, 110)
    ),
  ]

  beforeEach(() => {
    invalidatePriceTrend()
    mocks.queryRaw.mockReset()
    mocks.settingFind.mockReset()
    mocks.settingUpsert.mockReset()
    mocks.settingDeleteMany.mockReset()
    mocks.settingDeleteMany.mockResolvedValue({ count: 1 })
    mocks.queryRaw.mockImplementation(async (sql: string) => {
      if (/MAX\(ym\)/.test(sql)) return [{ ym: "2026-08" }]
      return rawRows()
    })
    mocks.settingFind.mockResolvedValue(null)
    mocks.settingUpsert.mockResolvedValue({})
  })

  it("5 分钟内命中缓存，invalidate 后重查；自定义清单走 app_setting", async () => {
    const first = await getPriceTrend({})
    expect(first?.composite.last).toBe(110)
    expect(mocks.queryRaw).toHaveBeenCalledTimes(2)
    await getPriceTrend({ basis: "net", gran: "quarter" })
    expect(mocks.queryRaw).toHaveBeenCalledTimes(2) // 原始行仍在缓存
    expect(mocks.settingFind).toHaveBeenCalledWith({
      where: { key: PRICE_WATCH_KEY },
    })

    mocks.settingFind.mockResolvedValue({ value: JSON.stringify(["A料"]) })
    const saved = await getPriceTrend({})
    expect(saved?.watch.custom).toBe(true)
    expect(saved?.watch.rows.map((r) => r.name)).toEqual(["A料"])

    invalidatePriceTrend()
    await getPriceTrend({})
    expect(mocks.queryRaw).toHaveBeenCalledTimes(4)
  })

  it("清单缺省/坏 JSON 当未设置；写操作从默认 Top8 起算", async () => {
    mocks.settingFind.mockResolvedValue({ value: "{坏json" })
    expect(await getSavedWatchlist()).toBeNull()

    // 默认清单只有 A 料一条（夹具），从它起算
    const added = await addWatchMaterial("A料")
    expect(added).toEqual({ ok: true, names: ["A料"] })
    expect(mocks.settingUpsert).not.toHaveBeenCalled() // 已在清单里，幂等不写

    const missing = await addWatchMaterial("不存在料")
    expect(missing.ok).toBe(false)
    if (!missing.ok) expect(missing.status).toBe(400)

    const removed = await removeWatchMaterial("A料")
    expect(removed).toEqual({ ok: true, names: [] })
    expect(mocks.settingUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: PRICE_WATCH_KEY },
        update: { value: "[]" },
      })
    )

    // 恢复默认：删掉自定义清单记录，回到默认 Top
    const reset = await resetWatchlist()
    expect(reset).toEqual({ ok: true, names: [] })
    expect(mocks.settingDeleteMany).toHaveBeenCalledWith({
      where: { key: PRICE_WATCH_KEY },
    })
  })

  it("getPriceDrill：任意样本材料复用聚合，口径一致且不读盯盘清单", async () => {
    mocks.settingFind.mockClear()
    const drill = await getPriceDrill("A料")
    expect(drill?.name).toBe("A料")
    expect(drill?.currentPrice).toBe(110)
    expect(drill?.qty12).toBe(120)
    expect(drill?.points).toHaveLength(12)
    // 查询不经过 app_setting（既不读也不写盯盘清单）
    expect(mocks.settingFind).not.toHaveBeenCalled()
    expect(mocks.settingUpsert).not.toHaveBeenCalled()

    // 不含税口径按 90% 折算（月度走势价格同步变小）
    const net = await getPriceDrill("A料", { basis: "net" })
    expect(net?.currentPrice).toBe(99)
    expect(net?.points[11].price).toBeLessThan(drill!.points[11].price!)

    // 与盯盘表里同一材料的下钻读数完全一致
    const page = await getPriceTrend({})
    expect(page?.drills[0]).toEqual(drill)

    // 非样本材料 / 空白 → null
    expect(await getPriceDrill("不存在料")).toBeNull()
    expect(await getPriceDrill("  ")).toBeNull()
  })
})
