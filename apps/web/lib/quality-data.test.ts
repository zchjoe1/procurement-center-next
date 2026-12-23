import { describe, expect, it } from "vitest"

import {
  aggregateQuality,
  batchKey,
  categoryOf,
  cleanLimsValue,
  isExternalBatch,
  pickOwner,
  reasonsOfDetail,
  toMonthlyTrend,
  verdictOfResult,
} from "./quality-data"

const list = {
  rows: [
    // 主批 + 大样（D）归同一批；多值日期/结论取首个
    ["A68009", "盘条H08A", "Φ5.5", "山西", "2026-11-27&nbsp;2026-11-27", "合格&nbsp;合格", "已批准", "5915890", ""],
    ["A68009D", "盘条H08A", "Φ5.5", "山西", "2026-11-27", "合格", "已批准", "5915891", ""],
    // 送样编码 S 必须剔除
    ["A67014S", "硅微粉（异常）", "粉", "本厂", "2026-11-25", "不合格", "已批准", "5915892", ""],
    // 非品管中心、回用粉、跨年均不进口径
    ["A68012", "盘条ER70S-6", "Φ5.5", "本地", "2026-11-24", "合格", "已批准", "5915893", "焊丝公司"],
    ["A68013", "焊剂回用粉", "粉", "本厂", "2026-11-23", "合格", "已批准", "5915894", ""],
    ["A68014", "大理石", "块", "昆明", "2025-11-23", "合格", "已批准", "5915895", ""],
    // 不合格批 + 跨委托复制品
    ["A68011", "滑石粉B", "粉", "广西", "2026-11-26", "不合格", "已批准", "5915896", "品管中心"],
    ["A68015", "萤石", "块", "德安", "2026-11-22", "合格", "已批准", "5915897", ""],
  ],
}

const details = [
  { detail: { samples: [{ id: "A68009-1", values: [] }, { id: "A68009D-1", values: [] }] } },
  {
    detail: {
      items: [{ name: "S", standard: "≤0.02" }],
      samples: [{ id: "A68011-1", values: ["0.036"] }],
      note_other: "粒度结论：不合格",
    },
  },
  // A68015 的样品其实属于 A68009 ⇒ 等价 stale_at，整批摘除
  { detail: { samples: [{ id: "A68009-2", values: [] }] } },
]

const intest = {
  rows: [["A68224", "检测中", "钛白粉", "山东", "2", "粉", "品管中心", "2026-11-27", ""]],
}
const rawmat = { rows: [["1701", "矿石粉", "1701088", "萤石"], ["1201", "碳钢盘条", "120101", "盘条"]] }

describe("桥检测数据口径（老项目解析规则）", () => {
  it("批号归并保 D 剔 S，多值判定取首个", () => {
    expect(batchKey("A68009D")).toBe("A68009")
    expect(batchKey("A68009F1")).toBe("A68009")
    expect(isExternalBatch("A67014S")).toBe(true)
    expect(isExternalBatch("A67002SN1")).toBe(true) // 派批归一后根为 A67002S
    expect(isExternalBatch("1016D")).toBe(false)
    expect(cleanLimsValue("2026-11-27&nbsp;2026-11-27")).toBe("2026-11-27")
    expect(verdictOfResult("合格&nbsp;合格")).toBe("合格")
    expect(verdictOfResult("不合格&nbsp;合格")).toBe("不合格")
  })

  it("最长前缀归属与不合格原因", () => {
    const owners = new Set(["A68009", "A68009D", "A68011"])
    expect(pickOwner("A68009D-1", owners)).toBe("A68009D")
    expect(pickOwner("A68009-2", owners)).toBe("A68009")
    expect(reasonsOfDetail(details[1].detail)).toEqual(["S", "粒度"])
  })

  it("聚合后的 KPI 与明细总数相等（红线），复制品不参与", () => {
    const { payload, allRows } = aggregateQuality({
      year: "2026",
      source: "http://127.0.0.1:18080",
      list,
      details,
      intest,
      rawmat,
    })
    const judged = allRows.filter((row) => row.state === "judged")
    expect(payload.redline).toEqual({
      monthly: payload.kpi.batches,
      batchList: judged.length,
      matched: true,
    })
    expect(judged.map((row) => row.entrust_no)).toEqual(["A68009", "A68011"])
    expect(payload.kpi.fail).toBe(1)
    expect(payload.kpi.rate).toBe(50)
    expect(judged.find((row) => row.entrust_no === "A68011")?.fail_items).toContain("S")
    expect(allRows.find((row) => row.state === "testing")?.test_date).toBe("—")

    const months = toMonthlyTrend(allRows)
    expect(months).toEqual([
      { key: "2026-11", batches: 2, pass: 1, fail: 1, rate: 50 },
    ])
    expect(payload.months).toEqual(months)
    expect(payload.breakdown.inflows[0]).toMatchObject({ label: "碳钢盘条", amount: 1 })
    expect(payload.breakdown.outflows[0]).toMatchObject({ label: "S", amount: 1 })
  })
})

describe("检测样品名归类（categoryOf）", () => {
  const map = new Map([
    ["不锈钢丝", "不锈钢丝"],
    ["盘条H08A", "碳钢盘条"],
    ["还原铁粉", "铁合金粉"],
  ])

  it("精确名与括号基础名直接命中", () => {
    expect(categoryOf("不锈钢丝", map)).toBe("不锈钢丝")
    expect(categoryOf("还原铁粉（药）", map)).toBe("铁合金粉")
  })

  it("NC 物料名前缀命中（LIMS 带规格后缀的变体）", () => {
    expect(categoryOf("不锈钢丝H00Cr21Ni10T", map)).toBe("不锈钢丝")
  })

  it("特例关键词兜底落在 NC 二级细类", () => {
    expect(categoryOf("盘条H08G", map)).toBe("碳钢盘条") // 关键词命中，前缀未命中
    expect(categoryOf("钾钠水玻璃(3.1M)", map)).toBe("化工粉料")
    expect(categoryOf("药芯焊丝盘", map)).toBe("药芯焊丝")
    expect(categoryOf("钛白粉(H)", map)).toBe("钛系列粉")
    expect(categoryOf("纸箱单瓦楞", map)).toBe("纸箱")
    expect(categoryOf("塑料打包带", map)).toBe("塑料制品")
  })

  it("映射表停在一级分类时不与细类并列", () => {
    const rootOnly = new Map([
      ["盘条H08A", "钢材"],
      ["不锈钢丝", "焊接材料"],
    ])
    expect(categoryOf("盘条H08G", rootOnly)).toBe("碳钢盘条")
    expect(categoryOf("不锈钢丝H00Cr21Ni10T", rootOnly)).toBe("不锈钢丝")
  })

  it("全部落空留未分类，不猜", () => {
    expect(categoryOf("某种没见过的东西", map)).toBe("未分类")
    expect(categoryOf("", map)).toBe("未分类")
  })
})
