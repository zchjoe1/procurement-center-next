import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { buildXlsxBytes } from "./xlsx-export"
import { readXlsxSheetRows, readXlsxSheetXml } from "./xlsx-read"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { RebuildPlanData } from "./rebuild-plan-data"

const rebuildFixture: RebuildPlanData = {
  year: 2027, generatedAt: "2026-12-12T00:00:00.000Z",
  rows: [{
    no: 1, category: "碳钢盘条", code: "12010100000001", name: "盘条H08A", spec: "", unit: "吨",
    price: 3500, need: 31865, reserve: 0, total: 31865, stock: 0, qty: 31865,
    amount: 111500000, years: { 2026: 31865 }, source: "",
  }],
  categories: [{
    name: "碳钢盘条", qty: 31865, amount: 111500000, rows: 1, color: "sky",
    monthlyQty: 2655, monthlyAmount: 9291667, quarterlyQty: 7966, quarterlyAmount: 27875000,
  }],
  total: 111500000, detailTotal: 111500000, bTotal: 0,
  bridgeRows: 1, rawmatRows: 1, invoiceRows: 1,
}

import seed from "@/lib/annual-plans-seed.json"
import type { AnnualPlan } from "./plan-types"
import { ACTUAL_BY_CATEGORY_YUAN, ACTUAL_TOTAL_YUAN } from "./data/plan-actuals"
import {
  actualAmountOf,
  actualKeysOf,
  biggestGap,
  categoryRows,
  compareRows,
  detailTotals,
  kpiOf,
  paymentSplitOf,
} from "./plan-data"

// 年度计划已入库（lib/annual-plan-store.ts），数据断言直接对着同一份种子：
// 页面/接口读到的就是这份种子播种进去的行，测试不再依赖已删除的静态生成物。
const ANNUAL_PLANS = seed as unknown as Record<number, AnnualPlan>
const planOf = (year: number): AnnualPlan | null => ANNUAL_PLANS[year] ?? null
import { PlanReport } from "./plan-report"
import { annualPlanFromRebuild } from "./rebuild-plan-view"
import {
  TreasuryGridView,
} from "@/components/blocks/data-grid-expansion-2/components/data-grid-view"
import {
  SUMMARY_KEY,
  type IFinanceLine,
} from "@/components/blocks/data-grid-expansion-2/components/data"

describe("年度计划静态数据", () => {
  it("三份 Excel 都在，明细金额合计与封面总额一致", () => {
    for (const year of [2025, 2026, 2027]) {
      const plan = planOf(year)
      expect(plan).not.toBeNull()
      const sum = detailTotals(plan!.details).amount
      expect(Math.abs(sum - plan!.total)).toBeLessThan(100)
      expect(plan!.categories.length).toBeGreaterThan(0)
    }
  })

  it("2024 没有计划文件，不编造数据", () => {
    expect(planOf(2024)).toBeNull()
  })

  it("完成率只比金额：2026 实际/计划约 94%", () => {
    const plan = planOf(2026)!
    const kpi = kpiOf(plan)
    expect(kpi.actual).toBe(ACTUAL_TOTAL_YUAN[2026])
    expect(kpi.pct).toBeGreaterThan(90)
    expect(kpi.pct).toBeLessThan(100)
  })

  it("现款/承兑：2026 用源值，2027 草案按封面口径 40%/60% 推导并标记", () => {
    const p2026 = planOf(2026)!
    const paid2026 = paymentSplitOf(p2026)
    expect(paid2026.derived).toBe(false)
    expect(paid2026.cash).toBe(p2026.cash)
    expect(paid2026.acceptance).toBe(p2026.acceptance)

    const draft = annualPlanFromRebuild(rebuildFixture)
    const paid2027 = paymentSplitOf(draft)
    expect(paid2027.derived).toBe(true)
    expect(paid2027.cash + paid2027.acceptance).toBeCloseTo(draft.total / 12, 0)
    expect(paid2027.acceptance / (paid2027.cash + paid2027.acceptance)).toBeCloseTo(0.6, 5)
  })

  it("类别实际金额互斥，不重复计算也不超过年度总额", () => {
    const rows = compareRows(planOf(2026)!)
    const sum = rows.reduce((total, r) => total + r.actual, 0)
    expect(sum).toBeLessThanOrEqual(ACTUAL_TOTAL_YUAN[2026])
    expect(sum).toBeGreaterThan(ACTUAL_TOTAL_YUAN[2026] * 0.8)
  })

  it("分类占比按全年计划算，条形按最大品类归一化", () => {
    const plan = planOf(2026)!
    const rows = categoryRows(plan, "year")
    expect(rows.length).toBe(plan.categories.length)
    expect(Math.max(...rows.map((r) => r.bar))).toBe(100)
    const share = rows.reduce((sum, r) => sum + r.share, 0)
    expect(share).toBeGreaterThan(90)
    expect(share).toBeLessThanOrEqual(100.1)
  })

  it("偏差最大按金额绝对值，不按百分比", () => {
    const rows = compareRows(planOf(2026)!)
    const best = biggestGap(rows)!
    for (const row of rows) {
      expect(Math.abs(row.delta)).toBeLessThanOrEqual(Math.abs(best.delta))
    }
  })
})

describe("重建计划：季度与去年实际映射", () => {
  it("季度按采购数量÷4均分，季度金额=季度数量×计划价格，四季之和等于采购数量", () => {
    const data: RebuildPlanData = {
      ...rebuildFixture,
      rows: [
        { ...rebuildFixture.rows[0], qty: 31865, price: 3500, amount: 111527500 },
        {
          ...rebuildFixture.rows[0], no: 2, name: "反包焊丝", code: "36020000000001",
          price: 0, need: 0, reserve: 0, total: 0, stock: 0, qty: 0, amount: 123456,
        },
      ],
    }
    const plan = annualPlanFromRebuild(data)
    const row = plan.details[0]
    // 全年均分 + 尾差分配：内部四份之和 = 采购数量；取整后四季相加 = 取整后的采购数量
    for (const q of [row.q1, row.q2, row.q3, row.q4]) {
      expect(Math.abs(q - row.qty / 4)).toBeLessThanOrEqual(1)
    }
    expect(row.q1 + row.q2 + row.q3 + row.q4).toBeCloseTo(row.qty, 8)
    const roundedQuarterSum = [row.q1, row.q2, row.q3, row.q4]
      .map((v) => Math.round(v)).reduce((a, b) => a + b, 0)
    expect(roundedQuarterSum).toBe(Math.round(row.qty))
    expect(row.q1Amount).toBeCloseTo(row.q1 * row.price, 8)
    expect(row.q2Amount + row.q3Amount + row.q4Amount).toBeCloseTo(
      (row.q2 + row.q3 + row.q4) * row.price, 8
    )
    expect([row.q1, row.q2, row.q3, row.q4].some((v) => v > 0)).toBe(true)

    // 无计划价格的整笔金额行：采购数量为 0，四季保持 0（不拆整笔金额、也不算错）
    const noPrice = plan.details[1]
    expect(noPrice.q1 + noPrice.q2 + noPrice.q3 + noPrice.q4).toBe(0)
    expect(noPrice.q1Amount + noPrice.q2Amount + noPrice.q3Amount + noPrice.q4Amount).toBe(0)
    expect(noPrice.amount).toBe(123456)
  })

  it("12 个分类去年实际都能对上（混合粉无历史分类，预期 0）", () => {
    const actual2026 = ACTUAL_BY_CATEGORY_YUAN[2026]
    // 老表 2026 对应值（元）：前两个是原有映射，这次补齐后 5 个
    const expected: Record<string, number> = {
      碳钢盘条: 195362635,
      钢带: 38052861,
      不锈钢丝: 104560020,
      有色金属: 15546337,
      化工原料: 14357377 + 11060316,
      矿石: 35892836,
      钛系列: 26181842,
      铁合金: 115319170,
      加工原材料: 8626561,
      混合粉: 0,
      包装材料: 33435677,
      其他: 3488856,
    }
    for (const [name, amount] of Object.entries(expected)) {
      const keys = actualKeysOf(name)
      if (name === "混合粉") {
        expect(keys).toEqual([])
        expect(actualAmountOf(name, actual2026)).toBe(0)
        continue
      }
      expect(keys.length).toBeGreaterThan(0)
      for (const key of keys) expect(actual2026[key]).toBeGreaterThan(0)
      expect(actualAmountOf(name, actual2026)).toBe(amount)
    }
    // 关键多对一：化工原料 = 化工 + 水玻璃
    expect(actualKeysOf("化工原料")).toEqual(["化工", "水玻璃"])
  })
})

describe("PlanReport 页面", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true, json: async () => rebuildFixture,
    }))
  })

  it("默认 2027 草案，四块卡与关键 KPI 都渲染", async () => {
    render(<PlanReport initialData={rebuildFixture} />)
    await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())

    // ReUI 没有页面级大字标题；页面标题只在卡片内用 FrameTitle。
    // 官方 chart-54 的标题是卡片内 h3「年度采购计划」，不是页面级大字。
    // 官方 chart-1 的卡片内 h2 是 text-sm，不是页面级大字。
    expect([...document.querySelectorAll("h2")].some((h) => h.className.includes("text-2xl"))).toBe(false)
    for (const label of ["计划金额", "计划数量", "完成率", "现款 / 承兑"]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    }
    // 2027 草案的现款/承兑按封面口径推导，卡片必须标出来源而不是假装有源数据
    expect(screen.getByText(/按封面口径/)).toBeInTheDocument()
    expect(screen.getByText(/[\d.]+\/[\d.]+亿/)).toBeInTheDocument()
    expect(screen.getByText("采购品类计划构成")).toBeInTheDocument()
    expect(screen.getByText("计划明细")).toBeInTheDocument()
    for (const head of ["计划价格", "需要数量", "合理储备", "采购数量", "采购金额", "Q1数量", "Q1金额", "Q2数量", "Q2金额", "Q3数量", "Q3金额", "Q4数量", "Q4金额"]) {
      expect(screen.getAllByText(head).length).toBeGreaterThan(0)
    }
    expect(screen.getByText(/采购品类计划明细/)).toBeInTheDocument()
    // 四卡去外壳后不再显示「年度计划概览 / 草案」冗余标题与徽章
    expect(screen.queryByText("年度计划概览")).not.toBeInTheDocument()
    expect(screen.queryByText("草案")).not.toBeInTheDocument()
    expect(screen.getAllByText(/\d+\.\d+ 亿元/).length).toBeGreaterThan(0)
    expect(screen.getByRole("combobox", { name: "计划年度" })).toBeInTheDocument()
  })

  it("年份下拉框显示当前年份，2024 无计划数据", async () => {
    render(<PlanReport initialData={rebuildFixture} />)
    await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())
    expect(screen.getByRole("combobox", { name: "计划年度" })).toHaveTextContent("2027 年")
    expect(planOf(2024)).toBeNull()
  })

  it("2027 草案数据标记为草案", () => {
    expect(ANNUAL_PLANS[2027].draft).toBe(true)
    expect(ANNUAL_PLANS[2027].cash).toBeNull()
  })

  it("明细表是可折叠的父子结构，父行按类别分组", async () => {
    render(<PlanReport initialData={rebuildFixture} />)
    await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())
    expect(screen.getByRole("textbox", { name: "搜索类别或物料" })).toBeInTheDocument()
    expect(screen.queryByText("类别筛选")).not.toBeInTheDocument()
    expect(screen.getByRole("combobox", { name: "计划年度" })).toBeInTheDocument()
    expect(ANNUAL_PLANS[2026].details.length).toBeGreaterThan(150)
    // 合计行取的是当前筛选后的数据，未筛选时应与全年明细一致
    expect(detailTotals(ANNUAL_PLANS[2026].details).qty).toBeGreaterThan(100000)
  })

  it("明细表底部只保留「计划合计」一行，不再显示「采购金额小结」", async () => {
    render(<PlanReport initialData={rebuildFixture} />)
    await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())
    expect(screen.getByText("计划合计")).toBeInTheDocument()
    expect(screen.getByText("1 个类别")).toBeInTheDocument()
    expect(screen.queryByText("采购金额小结")).not.toBeInTheDocument()
    expect(screen.queryByText(/可见 \d+ 项 \/ 全部 \d+ 类/)).not.toBeInTheDocument()
  })

  it("年度计划明细首列不显示占比圆环；同款汇总表默认仍显示占比圆环", async () => {
    const view = render(<PlanReport initialData={rebuildFixture} />)
    await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())
    // 首列仍有展开箭头，但没有占比圆环按钮 / 百分比 aria-label
    expect(view.getByRole("button", { name: /展开碳钢盘条的明细/ })).toBeInTheDocument()
    expect(view.queryByRole("button", { name: /占比/ })).toBeNull()
    expect(view.container.querySelector('[aria-label*="占比"]')).toBeNull()
    view.unmount()

    // 采购分析共用的汇总表默认 true：占比圆环仍在
    const line: IFinanceLine = {
      id: "steel",
      label: "钢材",
      section: "operating",
      share: 65,
      values: { [SUMMARY_KEY]: { actual: 650, plan: 1000 } },
    }
    const grid = render(<TreasuryGridView lines={[line]} summaryMode />)
    expect(grid.getByRole("button", { name: "钢材占比 65.0%" })).toBeInTheDocument()
    grid.unmount()
  })

  it("summaryMode 两种模式不串：true 是采购方式五列，\"plan\" 才是计划字段列", () => {
    const line: IFinanceLine = {
      id: "steel",
      label: "钢材",
      section: "operating",
      share: 65,
      values: { [SUMMARY_KEY]: { actual: 650, plan: 1000 } },
    }
    const method = render(<TreasuryGridView lines={[line]} summaryMode />)
    const headers = [...method.container.querySelectorAll("thead th")].map((th) =>
      th.textContent?.trim()
    )
    expect(headers.slice(0, 5)).toEqual([
      "采购方式 / 品类",
      "采购金额",
      "占比",
      "上年同期",
      "同比",
    ])
    expect(method.container.textContent).not.toContain("计划合计")
    method.unmount()

    const plan = render(
      <TreasuryGridView lines={[line]} summaryMode="plan" showShareRing={false} />
    )
    const planHeaders = [...plan.container.querySelectorAll("thead th")].map((th) =>
      th.textContent?.trim()
    )
    expect(planHeaders).toContain("计划价格")
    expect(plan.container.textContent).toContain("计划合计")
    plan.unmount()
  })
})

describe("导出 xlsx", () => {
  it("生成合法 zip 包且包含计划封面与明细两个 sheet", () => {
    const bytes = buildXlsxBytes([
      { name: "计划封面", rows: [["2026 年物资采购计划"], ["全年资金", 675141296]] },
      { name: "明细", rows: [["序号", "类别"], [1, "盘元"]] },
    ])
    expect(bytes[0]).toBe(0x50)
    expect(bytes[1]).toBe(0x4b)
    const text = new TextDecoder().decode(bytes)
    expect(text).toContain("计划封面")
    expect(text).toContain("明细")
    expect(text).toContain("worksheets/sheet2.xml")
  })

  it("明细最后一行补回「总计」：G–T 只引用分类汇总行，缓存值与封面合计一致", async () => {
    const exportFixture: RebuildPlanData = {
      ...rebuildFixture,
      rows: [
        {
          ...rebuildFixture.rows[0],
          no: 1,
          category: "碳钢盘条",
          name: "盘条H08A",
          price: 100,
          need: 100,
          reserve: 10,
          total: 110,
          stock: 5,
          qty: 105,
          amount: 10500,
        },
        {
          ...rebuildFixture.rows[0],
          no: 2,
          category: "钢带",
          code: "14010100000001",
          name: "钢带A",
          price: 200,
          need: 50,
          reserve: 5,
          total: 55,
          stock: 0,
          qty: 55,
          amount: 11000,
        },
      ],
      categories: [
        { ...rebuildFixture.categories[0], name: "碳钢盘条", qty: 105, amount: 10500, rows: 1 },
        { ...rebuildFixture.categories[0], name: "钢带", qty: 55, amount: 11000, rows: 1 },
      ],
      total: 21500,
      detailTotal: 21500,
      bridgeRows: 2,
      rawmatRows: 2,
      invoiceRows: 2,
    }
    const origCreate = URL.createObjectURL
    const origRevoke = URL.revokeObjectURL
    const origClick = HTMLAnchorElement.prototype.click
    let captured: Blob | null = null
    URL.createObjectURL = (blob: Blob) => {
      captured = blob
      return "blob:test"
    }
    URL.revokeObjectURL = vi.fn()
    HTMLAnchorElement.prototype.click = vi.fn()
    try {
      render(<PlanReport initialData={exportFixture} />)
      await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())
      fireEvent.click(screen.getByRole("button", { name: /导出 Excel/ }))
      expect(captured).not.toBeNull()
      const bytes = new Uint8Array(await captured!.arrayBuffer())

      const rows = readXlsxSheetRows(bytes, "明细")
      const last = rows[rows.length - 1]
      expect(last[0] ?? null).toBeNull()
      expect(last[1]).toBe("总计")
      for (let c = 2; c <= 5; c++) expect(last[c] ?? null).toBeNull()

      const summaryRows = rows
        .map((r, i) => ({ r, i }))
        .filter(({ r }) => typeof r[1] === "string" && (r[1] as string).endsWith(" 汇总"))
      expect(summaryRows).toHaveLength(2)
      // 明细表头改成与 2026 相同的 3 行 + 单位行，数据从第 6 行开始 → 汇总行为 7、9
      expect(summaryRows.map(({ i }) => i + 1)).toEqual([7, 9])

      const xml = readXlsxSheetXml(bytes, "明细")
      const rowNumber = rows.length
      const colIndex: Record<string, number> = {
        G: 6, H: 7, I: 8, J: 9, K: 10, L: 11, M: 12, N: 13,
        O: 14, P: 15, Q: 16, R: 17, S: 18, T: 19,
      }
      for (const [col, idx] of Object.entries(colIndex)) {
        const cell = xml.match(
          new RegExp(`<c r="${col}${rowNumber}"[^>]*><f>([^<]*)</f><v>([^<]*)</v></c>`)
        )
        expect(cell, col).not.toBeNull()
        // 只加各分类汇总行（G7+G9），不是把明细行与汇总行一起加导致双计
        expect(cell![1]).toBe(`${col}7+${col}9`)
        const expectedCache = summaryRows.reduce(
          (sum, { r }) => sum + Number(r[idx] ?? 0),
          0
        )
        expect(Number(cell![2])).toBeCloseTo(expectedCache, 6)
        expect(Number(last[idx])).toBeCloseTo(expectedCache, 6)
      }

      // 封面合计（分类汇总之和）与明细「总计」的采购数量 K / 金额 L 口径一致
      const cover = readXlsxSheetRows(bytes, "计划封面")
      const coverTotalRow = cover.find((r) => r[0] === "合计")
      expect(coverTotalRow).toBeDefined()
      expect(Number(coverTotalRow![2])).toBeCloseTo(Number(last[10]), 6)
      expect(Number(coverTotalRow![4])).toBeCloseTo(Number(last[11]), 6)
      expect(xml).not.toMatch(/#REF!|#VALUE!|#DIV\/0!|#NAME\?|#N\/A/)
    } finally {
      URL.createObjectURL = origCreate
      URL.revokeObjectURL = origRevoke
      HTMLAnchorElement.prototype.click = origClick
    }
  })

  it("封面对齐 2026 正式版版式：14 列成对合并、宋体/黑框/白底/行高/打印设置、说明 2–5 与落款", async () => {
    const origCreate = URL.createObjectURL
    const origRevoke = URL.revokeObjectURL
    const origClick = HTMLAnchorElement.prototype.click
    let captured: Blob | null = null
    URL.createObjectURL = (blob: Blob) => {
      captured = blob
      return "blob:test"
    }
    URL.revokeObjectURL = vi.fn()
    HTMLAnchorElement.prototype.click = vi.fn()
    try {
      render(<PlanReport initialData={rebuildFixture} />)
      await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())
      fireEvent.click(screen.getByRole("button", { name: /导出 Excel/ }))
      const bytes = new Uint8Array(await captured!.arrayBuffer())
      const cover = readXlsxSheetRows(bytes, "计划封面")

      // 旧快照/未上传：封面小表回退内置默认 2027 销售计划 13 类
      expect(cover.some((r) => r[0] === "1、2027年产品销售计划总量：")).toBe(true)
      const headerIdx = cover.findIndex((r) => r[0] === "产品名称")
      expect(headerIdx).toBeGreaterThan(-1)
      expect([0, 2, 4, 6, 8, 10, 12].map((i) => cover[headerIdx][i])).toEqual([
        "产品名称", "焊条", "焊丝", "焊带、焊剂", "有色", "合计", "备注",
      ])
      const values = cover[headerIdx + 1]
      expect(values[0]).toBe("数量(吨)")
      expect(Number(values[2])).toBeCloseTo(86539.45, 2)
      expect(Number(values[4])).toBeCloseTo(10279, 6)
      expect(values[6]).toBe("288、4,500")
      expect(Number(values[8])).toBeCloseTo(636, 6)
      expect(Number(values[10])).toBeCloseTo(102242.45, 2)

      const flat = cover.map((r) => r.map((c) => (c == null ? "" : String(c))).join(" "))
      expect(flat.some((t) => t.includes("2、需要量：根据销售计划中各种焊条、焊丝品种、规格数量，按现行“配方”结合实际消耗数量综合计算的。"))).toBe(true)
      expect(flat.some((t) => t.includes("3、价格：含税到厂（站），以现执行价结合市场预期为基础，综合平衡而编制的。"))).toBe(true)
      expect(flat.some((t) => t.includes("4、月、季采购数量、金额：按2027年全年平均计"))).toBe(true)
      expect(flat.some((t) => t.includes("5、"))).toBe(true)
      expect(flat.some((t) => t.includes("钢材价格回落"))).toBe(false)
      expect(flat.some((t) => t.includes("自动生成") || t.includes("草案"))).toBe(false)
      const signIdx = cover.findIndex((r) => r[8] === "编制：物资采购中心")
      expect(signIdx).toBeGreaterThan(-1)
      expect(cover[signIdx + 1][8]).toMatch(/^\d{4}\.\d{1,2}\.\d{1,2}\.$/)

      // 版式：封面 14 列、宋体 10/14、无填充（样式 14–22 都走 fillId=0）、黑色细实线、行高、合并、打印设置
      const xml = readXlsxSheetXml(bytes, "计划封面")
      expect(xml).toContain('<row r="1" ht="30" customHeight="1">')
      expect(xml).toContain('<row r="5" ht="23.25" customHeight="1">')
      expect(xml).toContain('<mergeCell ref="A1:N1"/>')
      expect(xml).toContain('<mergeCell ref="A5:E7"/>')
      expect(xml).toContain('<mergeCell ref="A10:B11"/>')
      expect(xml).toContain(`<mergeCell ref="I${signIdx + 1}:N${signIdx + 1}"/>`)
      expect(xml).toContain('<pageSetup paperSize="9" orientation="landscape"/>')
      expect(xml).toContain('s="14"')
      // 边框完整性：合并区尾部空列也要写出带边框的空白格；第 8 行用样式 23、第 29 行用样式 24
      expect(xml).toContain('<c r="K6" s="16"/>')
      expect(xml).toContain('<c r="N7" s="15"/>')
      expect(xml).toContain('<c r="A8" s="23"')
      expect(xml).toContain('<c r="N8" s="23"/>')
      expect(xml).toContain('<c r="N12" s="15"/>')
      const note2Row = cover.findIndex((r) => String(r[0] ?? "").startsWith("2、需要量"))
      expect(note2Row).toBeGreaterThan(-1)
      expect(xml).toContain(`<c r="A${note2Row + 1}" s="24"`)
      expect(xml).toContain(`<c r="N${note2Row + 1}" s="24"/>`)
      const stylesXml = new TextDecoder().decode(bytes).match(/<styleSheet[\s\S]*?<\/styleSheet>/)?.[0] ?? ""
      expect(stylesXml).toContain('<name val="宋体"/>')
      expect(stylesXml).toMatch(/<fonts count="6">/)
      const coverXfs = stylesXml.slice(stylesXml.indexOf("<cellXfs"))
      expect(coverXfs).toMatch(/<xf numFmtId="0" fontId="3" fillId="0" borderId="2"/)
      expect(coverXfs).toMatch(/<xf numFmtId="165" fontId="3" fillId="0" borderId="2"/)
    } finally {
      URL.createObjectURL = origCreate
      URL.revokeObjectURL = origRevoke
      HTMLAnchorElement.prototype.click = origClick
    }
  })

  it("封面小表随当前销售计划变化，不是写死当前上传值", async () => {
    const customFixture: RebuildPlanData = {
      ...rebuildFixture,
      salesPlanSummary: {
        electrode: 90012.5, wire: 10001, strip: 300, flux: 4500,
        nonferrous: 700, total: 105513.5,
      },
    }
    const origCreate = URL.createObjectURL
    const origRevoke = URL.revokeObjectURL
    const origClick = HTMLAnchorElement.prototype.click
    let captured: Blob | null = null
    URL.createObjectURL = (blob: Blob) => {
      captured = blob
      return "blob:test"
    }
    URL.revokeObjectURL = vi.fn()
    HTMLAnchorElement.prototype.click = vi.fn()
    try {
      render(<PlanReport initialData={customFixture} />)
      await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())
      fireEvent.click(screen.getByRole("button", { name: /导出 Excel/ }))
      const bytes = new Uint8Array(await captured!.arrayBuffer())
      const cover = readXlsxSheetRows(bytes, "计划封面")
      const headerIdx = cover.findIndex((r) => r[0] === "产品名称")
      const values = cover[headerIdx + 1]
      expect(Number(values[2])).toBeCloseTo(90012.5, 2)
      expect(Number(values[4])).toBeCloseTo(10001, 6)
      expect(values[6]).toBe("300、4,500")
      expect(Number(values[8])).toBeCloseTo(700, 6)
      expect(Number(values[10])).toBeCloseTo(105513.5, 2)
    } finally {
      URL.createObjectURL = origCreate
      URL.revokeObjectURL = origRevoke
      HTMLAnchorElement.prototype.click = origClick
    }
  })

  it("明细表头对齐 2026：单位独立行、三行表头、2027计划价格/合理储备数量/期末库存", async () => {
    const origCreate = URL.createObjectURL
    const origRevoke = URL.revokeObjectURL
    const origClick = HTMLAnchorElement.prototype.click
    let captured: Blob | null = null
    URL.createObjectURL = (blob: Blob) => {
      captured = blob
      return "blob:test"
    }
    URL.revokeObjectURL = vi.fn()
    HTMLAnchorElement.prototype.click = vi.fn()
    try {
      render(<PlanReport initialData={rebuildFixture} />)
      await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())
      fireEvent.click(screen.getByRole("button", { name: /导出 Excel/ }))
      const bytes = new Uint8Array(await captured!.arrayBuffer())
      const rows = readXlsxSheetRows(bytes, "明细")

      expect(rows[0][0]).toBe("表2：2027年原辅材料需要平衡计划表")
      expect(rows[0][19] ?? null).toBeNull()
      expect(rows[1][0]).toBe("单位：吨、元")
      expect(Array.from(rows[2].slice(0, 11), (v) => v ?? null)).toEqual([
        "序号", "类别", "名称", "型号规格、产地", "单位", "2027计划价格",
        "2027年", null, null, "期末库存", "2027年分季度采购",
      ])
      expect(Array.from({ length: 14 }, (_, i) => rows[3][6 + i] ?? null)).toEqual([
        "需要数量", "合理储备数量", "合计", null, "合计", null,
        "一季度", null, "二季度", null, "三季度", null, "四季度", null,
      ])
      expect(Array.from(rows[4].slice(10, 20), (v) => v ?? null)).toEqual([
        "采购数量", "金额", "采购数量", "金额", "采购数量", "金额",
        "采购数量", "金额", "采购数量", "金额",
      ])
      // 数据从第 6 行开始
      expect(rows[5][0]).toBe(1)

      const xml = readXlsxSheetXml(bytes, "明细")
      expect(xml).toContain('<mergeCell ref="A1:T1"/>')
      expect(xml).toContain('<mergeCell ref="A2:T2"/>')
      expect(xml).toContain('<mergeCell ref="A3:A5"/>')
      expect(xml).toContain('<mergeCell ref="G3:I3"/>')
      expect(xml).toContain('<mergeCell ref="J3:J5"/>')
      expect(xml).toContain('<mergeCell ref="K3:T3"/>')
      expect(xml).toContain('<mergeCell ref="G4:G5"/>')
      expect(xml).toContain('<mergeCell ref="K4:L4"/>')
      expect(xml).toContain('<mergeCell ref="S4:T4"/>')
    } finally {
      URL.createObjectURL = origCreate
      URL.revokeObjectURL = origRevoke
      HTMLAnchorElement.prototype.click = origClick
    }
  })
})
