import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * 供应星图取数：口径测试用纯函数夹具（不碰数据库），缓存壳测试 mock prisma。
 * 重点钉住：① 滚动窗口锚定完整月与区间 ② 根层 10 大类 + 尾部「其他采购」
 * ③ 三窗 top9 并集（切窗后已下钻材料仍可查）④ 供应商前 8 + 其余聚合 ⑤ 缓存失效重查。
 */
const mocks = vi.hoisted(() => ({
  queryRaw: vi.fn(),
}))

vi.mock("./db", () => ({
  prisma: { $queryRawUnsafe: mocks.queryRaw },
}))

import {
  buildStarMapData,
  getStarMapData,
  invalidateStarMap,
  latestCompleteMonth,
  resolveStarWindows,
  type StarRawRow,
} from "./star-map"

const row = (
  ym: string,
  p2: string,
  p4: string,
  mat: string,
  sup: string,
  cents: number
): StarRawRow => ({ ym, p2, p4, mat, sup, cents })

describe("供应星图窗口解析", () => {
  it("当月的半月数据不纳入窗口，退回上个月", () => {
    // 2026-12-20 13:00 +08:00
    const now = Date.UTC(2026, 11, 20, 5, 0, 0)
    expect(latestCompleteMonth("2026-12", now)).toBe("2026-11")
    expect(latestCompleteMonth("2026-11", now)).toBe("2026-11")
    expect(latestCompleteMonth("", now)).toBe("")
  })

  it("3/6/12 月的本期与上期区间", () => {
    const w = resolveStarWindows("2026-11")
    expect(w["3"]).toEqual({
      from: "2026-09",
      to: "2026-11",
      prevFrom: "2026-06",
      prevTo: "2026-08",
    })
    expect(w["6"]).toEqual({
      from: "2026-06",
      to: "2026-11",
      prevFrom: "2025-12",
      prevTo: "2026-05",
    })
    expect(w["12"]).toEqual({
      from: "2025-12",
      to: "2026-11",
      prevFrom: "2024-12",
      prevTo: "2025-11",
    })
  })
})

describe("buildStarMapData 聚合口径", () => {
  it("根层最多 10 大类，尾部并入「其他采购」，总额与各大类合计一致", () => {
    // 12 个不同品类：前 10 个金额 12..3（百万元），尾部 2 个合计 2.3（百万元）
    const cats: [string, string][] = [
      ["12", "1201"],
      ["12", "1202"],
      ["12", "1203"],
      ["14", "1401"],
      ["13", "1302"],
      ["15", "1501"],
      ["17", "1701"],
      ["18", "1801"],
      ["19", "1903"],
      ["36", "3602"],
      ["20", "2001"],
      ["11", "1101"],
    ]
    const rows = cats.map(([p2, p4], i) =>
      row(
        "2026-11",
        p2,
        p4,
        `材料${i}`,
        `供应商${i}`,
        i < 10 ? (12 - i) * 100_000_000 : i === 10 ? 150_000_000 : 80_000_000
      )
    )
    const data = buildStarMapData(rows, "2026-11")
    const win = data.w["12"]
    expect(win.cats).toHaveLength(11)
    expect(win.cats.find((c) => c.cat === "其他采购")?.amt).toBe(2_300_000)
    expect(win.cats[0]?.cat).toBe("碳钢盘条")
    expect(win.amt).toBe(77_300_000)
    expect(win.cats.reduce((s, c) => s + c.amt, 0)).toBe(win.amt)
  })

  it("本期/上期金额按相邻等长窗口取值（材料、供应商、品类同口径）", () => {
    const rows = [
      row("2026-11", "12", "1201", "盘条H08A", "八一钢铁", 500_000_000),
      row("2025-11", "12", "1201", "盘条H08A", "八一钢铁", 400_000_000),
      row("2026-08", "12", "1201", "盘条H08A", "八一钢铁", 300_000_000),
    ]
    const data = buildStarMapData(rows, "2026-11")
    const m12 = data.w["12"].cats[0]
    // 12m 窗口 2025-12..2026-11：本期含 2026-11(500万) + 2026-08(300万)，上期 2025-11(400万)
    expect(m12.amt).toBe(8_000_000)
    expect(m12.amtPrev).toBe(4_000_000)
    expect(m12.top[0]).toMatchObject({
      name: "盘条H08A",
      amt: 8_000_000,
      amtPrev: 4_000_000,
      ns: 1,
      sups: [{ name: "八一钢铁", amt: 8_000_000, amtPrev: 4_000_000 }],
    })
    // 3m 窗口 2026-09..11：本期只有 2026-11(500万)，上期 2026-06..08(300万)
    const m3 = data.w["3"].cats[0]
    expect(m3.amt).toBe(5_000_000)
    expect(m3.amtPrev).toBe(3_000_000)
    expect(data.supMats["12"]["八一钢铁"]).toMatchObject({
      amt: 8_000_000,
      amtPrev: 4_000_000,
    })
    expect(data.supMats["3"]["八一钢铁"]).toMatchObject({
      amt: 5_000_000,
      amtPrev: 3_000_000,
    })
  })

  it("大类材料保留三窗 top9 并集：切到 3 月后已下钻材料仍可取数（为 0 不丢行）", () => {
    const rows: StarRawRow[] = []
    // 12 月窗口内只有 2025-12 的高金额材料 M10；3 月窗口（2026-09..11）只有 M1..M9
    rows.push(row("2025-12", "12", "1202", "M10", "S10", 900_000_000))
    for (let i = 1; i <= 9; i++) {
      rows.push(row("2026-10", "12", "1202", `M${i}`, `S${i}`, i * 10_000_000))
    }
    const data = buildStarMapData(rows, "2026-11")
    const c12 = data.w["12"].cats[0]
    const c3 = data.w["3"].cats[0]
    expect(c12.top[0]?.name).toBe("M10") // 12 月 top9 含 M10
    expect(c12.top).toHaveLength(10) // 并集 10 个
    expect(c3.top.find((m) => m.name === "M10")?.amt).toBe(0) // 3 月不在本期，但行还在
    expect(c3.top[0]?.name).toBe("M9") // 当前窗口按金额降序
    expect(data.w["3"].cats[0].top.slice(0, 9).map((m) => m.name)).not.toContain("M10")
  })

  it("供应商供货材料只带前 8 种 + 其余聚合，且 8 种 + 其余 = 总额", () => {
    const rows: StarRawRow[] = []
    for (let i = 1; i <= 10; i++) {
      rows.push(
        row("2026-11", "12", "1201", `M${i}`, "大供应商", i * 10_000_000)
      )
    }
    rows.push(row("2026-08", "12", "1201", "M10", "大供应商", 5_000_000))
    const data = buildStarMapData(rows, "2026-11")
    const profile = data.supMats["3"]["大供应商"]
    expect(profile.top).toHaveLength(8)
    expect(profile.top[0]).toEqual({
      name: "M10",
      amt: 1_000_000,
      amtPrev: 50_000, // 5_000_000 分 = 5 万元
    })
    expect(profile.restN).toBe(2)
    expect(profile.restAmt).toBe(300_000) // M1 + M2 = 10万 + 20万？按 1M/2M 分 → 见下断言
    expect(
      profile.top.reduce((s, m) => s + m.amt, 0) + profile.restAmt
    ).toBe(profile.amt)
  })
})

describe("供应星图取数缓存", () => {
  beforeEach(() => {
    mocks.queryRaw.mockReset()
    invalidateStarMap()
    mocks.queryRaw.mockImplementation(async (sql: string) => {
      if (sql.includes("MAX(ym)")) return [{ m: "2026-11" }]
      return []
    })
  })

  it("同键连续两次只查一次库，失效后重查", async () => {
    await getStarMapData()
    const first = mocks.queryRaw.mock.calls.length
    expect(first).toBe(2)
    await getStarMapData()
    expect(mocks.queryRaw.mock.calls.length).toBe(first)
    invalidateStarMap()
    await getStarMapData()
    expect(mocks.queryRaw.mock.calls.length).toBeGreaterThan(first)
  })
})
