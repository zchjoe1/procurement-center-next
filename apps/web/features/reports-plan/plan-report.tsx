"use client"

/**
 * 报表中心 · 年度计划：真实计划数据（Excel 解析成静态文件）+ 真实发票完成率。
 *
 * 版式照 inv-design/plan 的设计稿，但组件全部用项目里已装的 ReUI：
 * Frame 外壳 + Badge + IconTile + ToggleGroup + Select + DataGrid。
 * 全员可见、默认只读；四块卡自上而下：概览 / 分类汇总 / 明细 / 计划 vs 实际。
 */
// useTable 实例与 React Compiler 不兼容（同日报页）。
"use no memo"

import { useMemo, useState } from "react"
import { Spinner } from "@/components/ui/spinner"
import {
  Frame,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import {
  CircleDollarSign,
  ClipboardList,
  DownloadIcon,
  GaugeCircle,
  Layers3,
  Scale,
  UploadIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import { TreasuryGridView as DataGrid2 } from "@/components/blocks/data-grid-expansion-2/components/data-grid-view"
import { SUMMARY_KEY, type IFinanceLine } from "@/components/blocks/data-grid-expansion-2/components/data"
import { Chart as Chart27 } from "@/components/blocks/chart-27/components/chart"
import { Chart as KpiChart } from "@/components/blocks/chart-15/components/chart"
import type { InventoryMetric } from "@/components/blocks/chart-1/components/data"

import {
  actualAmountOf,
  kpiOf,
  num,
  normalizeCategoryName,
  paymentSplitOf,
  yi,
} from "./plan-data"
import { PLAN_YEARS, type PlanDetail } from "./plan-types"
import type { RebuildPlanData } from "./rebuild-plan-data"
import { annualPlanFromRebuild, splitQuarters } from "./rebuild-plan-view"
import { toRebuildCategoryPeriods } from "./rebuild-chart-data"
import { buildXlsxBytes, type Sheet } from "./xlsx-export"
import { staticPlanActuals, type PlanActuals } from "./plan-actuals-types"
import { PlanSalesUploadDialog } from "./plan-sales-upload-dialog"
import {
  DEFAULT_SALES_PLAN_CATEGORIES,
  salesPlanCoverSummary,
} from "./sales-plan-2027"

const YEAR_OPTIONS = [2025, 2026, 2027]

// 明细行样式：普通行 / 未匹配行（浅黄底，导出 Excel 里一眼认出，沿用 2026 量价）
const DETAIL_STYLE = [8, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]
const DETAIL_STYLE_UNMATCHED = [12, 10, 10, 10, 10, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11]

export function PlanReport({
  initialData,
  actuals,
  canUpload = false,
}: {
  initialData: RebuildPlanData | null
  /** 服务端实时汇总的实际采购数据；缺省回退静态 plan-actuals（单测/SSR 兼容）。 */
  actuals?: PlanActuals
  canUpload?: boolean
}) {
  const [year, setYear] = useState(2027)
  const [salesDialogOpen, setSalesDialogOpen] = useState(false)
  const [salesBusy, setSalesBusy] = useState(false)
  // 数据由路由页在服务端取好后传入，打开页面即带数据（与库存页/日报页一致）
  const rebuild = initialData
  const actualsData = useMemo(() => actuals ?? staticPlanActuals(), [actuals])

  const plan = useMemo(() =>
    year === 2027 && rebuild ? annualPlanFromRebuild(rebuild) : null
  , [year, rebuild])
  const kpi = useMemo(() => (plan ? kpiOf(plan, actualsData) : null), [plan, actualsData])
  const chartData = useMemo(() =>
    rebuild && year === 2027 ? toRebuildCategoryPeriods(rebuild, actualsData) : undefined
  , [rebuild, year, actualsData])
  const metricItems = useMemo<InventoryMetric[]>(() => {
    if (!plan || !kpi) return []
    const payment = paymentSplitOf(plan, kpi)
    // 季度计划量/金额取明细表 q1~q4 真值（源表口径，均摊年度也照实画）。
    const rows = plan.details
    const qAmount = [
      rows.reduce((s, r) => s + r.q1Amount, 0) / 1e8,
      rows.reduce((s, r) => s + r.q2Amount, 0) / 1e8,
      rows.reduce((s, r) => s + r.q3Amount, 0) / 1e8,
      rows.reduce((s, r) => s + r.q4Amount, 0) / 1e8,
    ]
    const qQty = [
      rows.reduce((s, r) => s + r.q1, 0),
      rows.reduce((s, r) => s + r.q2, 0),
      rows.reduce((s, r) => s + r.q3, 0),
      rows.reduce((s, r) => s + r.q4, 0),
    ]
    const share = (payment.cashShare ?? 40) / 100
    const spark = (values: number[]) =>
      values.map((value, i) => ({ marker: `Q${i + 1}`, value }))
    return [
      {
        id: "amount", label: "计划金额", unit: " 亿元", value: `${yi(plan.total)} 亿元`,
        delta: "", tone: "neutral", summary: "",
        icon: <CircleDollarSign className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />,
        chartData: spark(qAmount),
      },
      {
        id: "qty", label: "计划数量", unit: " 吨", value: `${num(kpi.qty, 0)} 吨`,
        delta: "", tone: "neutral", summary: "采购量 = 需求 + 储备 − 库存",
        icon: <Layers3 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />,
        chartData: spark(qQty),
      },
      {
        id: "rate", label: "完成率", unit: "", value: kpi.pct === null ? "—" : `${kpi.pct.toFixed(1)}%`,
        delta: "", tone: "neutral", summary: "该年度无实际采购数据",
        icon: <GaugeCircle className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />,
        chartData: [],
      },
      {
        id: "payment", label: "现款 / 承兑", unit: " 亿元",
        value: `${yi(payment.cash)}/${yi(payment.acceptance)}亿`,
        delta: "", tone: "neutral",
        summary: payment.derived
          ? `按封面口径：承兑60%(${num(payment.acceptance / 1e4, 0)}万)，现款40%(${num(payment.cash / 1e4, 0)}万)`
          : `现款占比 ${payment.cashShare?.toFixed(1) ?? "—"}%`,
        icon: <Scale className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />,
        // 季度现款按同一封面口径从真实季度金额推导，与卡面数值同源。
        chartData: spark(qAmount.map((v) => v * share)),
      },
    ]
  }, [plan, kpi])

  const rows = useMemo(() => plan?.details ?? [], [plan])

  // 官方 data-grid-expansion-2 的父子行：父=类别（真实合计），子=物料（计划金额）。
  const lines = useMemo<IFinanceLine[]>(() => {
    const grouped = new Map<string, typeof rows>()
    for (const detail of rows) {
      const key = normalizeCategoryName(detail.category)
      if (!grouped.has(key)) grouped.set(key, [])
      grouped.get(key)!.push(detail)
    }
    const actualByCategory = actualsData.byCategoryByYear[year] ?? {}
    return [...grouped.entries()].map(([name, details]) => {
      const planWan = details.reduce((sum: number, d: PlanDetail) => sum + d.amount, 0) / 1e4
      const actualWan = actualAmountOf(name, actualByCategory) / 1e4
      return {
        id: name,
        label: name,
        section: "operating" as const,
        values: { [SUMMARY_KEY]: { actual: actualWan, plan: planWan } },
        share: plan && plan.total > 0 ? (planWan / (plan.total / 1e4)) * 100 : 0,
        planFields: {
          unit: "—", price: null, source: "",
          need: details.reduce((sum: number, d: PlanDetail) => sum + d.need, 0),
          reserve: details.reduce((sum: number, d: PlanDetail) => sum + d.reserve, 0),
          total: details.reduce((sum: number, d: PlanDetail) => sum + d.total, 0),
          stock: details.reduce((sum: number, d: PlanDetail) => sum + d.stock, 0),
          qty: details.reduce((sum: number, d: PlanDetail) => sum + d.qty, 0),
          amount: details.reduce((sum: number, d: PlanDetail) => sum + d.amount, 0),
          q1: details.reduce((sum: number, d: PlanDetail) => sum + d.q1, 0),
          q2: details.reduce((sum: number, d: PlanDetail) => sum + d.q2, 0),
          q3: details.reduce((sum: number, d: PlanDetail) => sum + d.q3, 0),
          q4: details.reduce((sum: number, d: PlanDetail) => sum + d.q4, 0),
          q1Amount: details.reduce((sum: number, d: PlanDetail) => sum + d.q1Amount, 0),
          q2Amount: details.reduce((sum: number, d: PlanDetail) => sum + d.q2Amount, 0),
          q3Amount: details.reduce((sum: number, d: PlanDetail) => sum + d.q3Amount, 0),
          q4Amount: details.reduce((sum: number, d: PlanDetail) => sum + d.q4Amount, 0),
        },
        children: details.map((d: PlanDetail) => ({
          id: `${name}__${d.no}__${d.name}`,
          label: d.spec ? `${d.name}（${d.spec}）` : d.name,
          section: "operating" as const,
          values: { [SUMMARY_KEY]: { actual: 0, plan: d.amount / 1e4 } },
          share: planWan > 0 ? (d.amount / 1e4 / planWan) * 100 : 0,
          planFields: {
            unit: d.unit, price: d.price, need: d.need, reserve: d.reserve,
            source: d.source,
            total: d.total, stock: d.stock, qty: d.qty, amount: d.amount,
            q1: d.q1, q2: d.q2, q3: d.q3, q4: d.q4,
            q1Amount: d.q1Amount, q2Amount: d.q2Amount,
            q3Amount: d.q3Amount, q4Amount: d.q4Amount,
          },
        })),
      }
    })
  }, [rows, year, plan, actualsData])

  const exportXlsx = () => {
    if (!plan) return
    // 导出取整（只在这一层）：用户口径是「价格、数量这类字段只在显示层取整，内部计算保留
    // 精确小数」，页面本来就取整显示，导出的表跟着取整，别人拿到表格不会问「为什么页面上是
    // 整数、Excel 里有小数」。合计用取整后的分项相加（需要 + 储备），表内自洽；金额直接取
    // 四舍五入（不能写成 取整后数量 × 取整后价格——那会对每一行产生几百到几千元的漂移）。
    const ri = (n: number | null | undefined) => (Number.isFinite(Number(n)) ? Math.round(Number(n)) : 0)
    const cats = plan.categories
    // 一行的取整值。缓存值与单元格公式算出来的完全一致（Excel 重算前后不跳）：
    // 合计 = 需要 + 储备；采购数量 = 需要<=0 ? 0 : MAX(0, 合计 − 期末库存)；
    // 金额 = 采购数量 × 计划价格；季度数量原样取整，季度金额 = 季度数量 × 计划价格。
    const rowCalc = (d: (typeof rows)[number]) => {
      const price = ri(d.price)
      const need = ri(d.need)
      const reserve = ri(d.reserve)
      const stock = ri(d.stock)
      const total = need + reserve
      const qty = need <= 0 ? 0 : Math.max(0, total - stock)
      // 季度数量：按导出口径的采购数量做整数均分（尾差分配）；四季相加 = 采购数量 K 列
      const [q1, q2, q3, q4] = splitQuarters(qty)
      // 无计划价格的汇总行（反包焊丝 / 包装材料 / 其他 15 类：整笔金额，不是量×价）金额保持原值，
      // 不套 K*F 公式，否则整笔金额会被算成 0。
      const noPrice = price === 0
      return {
        price, need, reserve, stock, total, qty,
        amount: noPrice ? ri(d.amount) : qty * price,
        noPrice,
        q1, q2, q3, q4,
        q1Amount: q1 * price, q2Amount: q2 * price, q3Amount: q3 * price, q4Amount: q4 * price,
      }
    }
    const company = "四川大西洋焊接材料股份有限公司"
    const today = new Date()
    const exportDate = `${today.getFullYear()}.${today.getMonth() + 1}.${today.getDate()}.`

    // 明细按类别分组（先分组）：封面上的分类汇总要引用每个类别在明细表里的汇总行号。
    // 明细第 1–5 行是标题/单位/三行表头（与 2026 原表一致），数据从第 6 行开始，
    // 每个类别占「N 行明细 + 1 行汇总」。
    const grouped = new Map<string, typeof rows>()
    for (const d of rows) {
      const key = normalizeCategoryName(d.category)
      if (!grouped.has(key)) grouped.set(key, [])
      grouped.get(key)!.push(d)
    }
    const subRow = new Map<string, number>()
    const catQty = new Map<string, number>()
    const catAmt = new Map<string, number>()
    let rowCursor = 6
    for (const [category, group] of grouped) {
      rowCursor += group.length
      subRow.set(category, rowCursor)
      rowCursor += 1
      catQty.set(category, group.reduce((t, d) => t + rowCalc(d).qty, 0))
      catAmt.set(category, group.reduce((t, d) => t + rowCalc(d).amount, 0))
    }
    const totalRow = 12 + cats.length // 分类行 12..(12+n-1)，合计行紧随其后

    // ── 计划封面（对齐 2026 正式版）：14 列 A–N，按对合并；宋体 10、白底无填充、黑色细实线 ──
    const CS_TITLE = 21 // 宋体 14 加粗 居中无框
    const CS_SECTION = 18 // 宋体 10 加粗 左对齐无框
    const CS_UNIT = 19 // 宋体 10 常规 居中无框
    const CS_NOTE = 20 // 宋体 10 常规 左对齐无框
    const CS_HEAD = 16 // 宋体 10 加粗 居中换行 黑框
    const CS_TEXT = 14 // 宋体 10 常规 居中换行 黑框
    const CS_NUM = 15 // 宋体 10 常规 居中 黑框 0_
    const CS_BOLD_NUM = 17 // 宋体 10 加粗 居中 黑框 0_
    const CS_SIGN = 22 // 宋体 10 加粗 居中无框
    const CS_SECTION_LRT = 23 // 宋体 10 加粗 左对齐 上/左/右边框（正式版第 8 行样式）
    const CS_NOTE_TOP = 24 // 宋体 10 左对齐 仅上边框（正式版第 29 行样式）

    // 分类汇总引用明细汇总行，合计行 SUM 分类行；月均/季均 = 数量/金额 ÷ 12、4，改明细封面跟着动。
    const catCached = cats.map((c) => {
      const key = normalizeCategoryName(c.name)
      const qty = catQty.get(key) ?? ri(c.qty)
      const amount = catAmt.get(key) ?? ri(c.amount)
      return { qty, amount, mQty: qty / 12, mAmt: amount / 12, qQty: qty / 4, qAmt: amount / 4 }
    })
    const coverTotal = catCached.reduce(
      (t, c) => ({ qty: t.qty + c.qty, amount: t.amount + c.amount }),
      { qty: 0, amount: 0 }
    )
    const monthTotal = coverTotal.amount / 12
    const acceptance = monthTotal * 0.6
    const cash = monthTotal - acceptance

    const coverRows: Sheet["rows"] = []
    const coverStyles: (number | null | undefined)[][] = []
    const coverHeights: (number | undefined)[] = []
    const coverMerges: string[] = []
    const ROW_H = 23.25 // 31px，与正式版正文行高一致
    const pushCover = (
      row: Sheet["rows"][number],
      styles: (number | null | undefined)[],
      opts: { height?: number; merge?: string[] } = {}
    ) => {
      coverRows.push(row)
      coverStyles.push(styles)
      coverHeights.push(opts.height ?? ROW_H)
      if (opts.merge) coverMerges.push(...opts.merge)
    }
    const PAIRS = ["A:B", "C:D", "E:F", "G:H", "I:J", "K:L", "M:N"]
    const spanPairs = (rowNo: number) =>
      PAIRS.map((pair) => {
        const [a, b] = pair.split(":")
        return `${a}${rowNo}:${b}${rowNo}`
      })

    // 第 1 行：标题
    pushCover([`${company}${year}年物资供应（采购）计划`], [CS_TITLE], { height: 30, merge: ["A1:N1"] })
    // 第 2–7 行：一、采购资金（全年 / 月平均 / 备注，承兑 = 月平均×0.6，现款 = 月平均 − 承兑）
    pushCover([`一、${year}年物资供应（采购）资金（元）：`], [CS_SECTION], { merge: ["A2:N2"] })
    pushCover([null, null, null, null, null, null, null, null, null, null, null, null, "单位：元"], Array(14).fill(CS_UNIT), { merge: ["M3:N3"] })
    pushCover(["全年", null, null, null, null, "月平均", null, null, null, null, "备注", null, null, null], Array(14).fill(CS_HEAD), {
      merge: ["A4:E4", "F4:J4", "K4:N4"],
    })
    // 第 5 行（A5:E7 竖跨 3 行）：全年金额 = 合计行金额；F5:J5 月平均 = A5/12；K5:N5 备注
    pushCover([
      { f: `E${totalRow}`, v: coverTotal.amount },
      null, null, null, null,
      { f: "A5/12", v: monthTotal },
      null, null, null, null,
      "明细详见：原辅材料需要平衡计划表",
      null, null, null,
    ], [CS_NUM, null, null, null, null, CS_NUM, null, null, null, null, CS_TEXT], {
      merge: ["A5:E7", "F5:J5", "K5:N5"],
    })
    pushCover([null, null, null, null, null, "现款（预付款）", null, "承兑汇票", null, null, null, null, null, null], [null, null, null, null, null, CS_HEAD, null, CS_HEAD, null, null, CS_HEAD], {
      merge: ["F6:G6", "H6:J6", "K6:N6"],
    })
    pushCover([null, null, null, null, null, { f: "F5-H7", v: cash }, null, { f: "F5*0.6", v: acceptance }], [null, null, null, null, null, CS_NUM, null, CS_NUM, null, null, CS_NUM], {
      merge: ["F7:G7", "H7:J7", "K7:N7"],
    })
    // 第 8–24 行：二、物资采购分类汇总
    pushCover([`二、${year}年物资采购分类汇总：`], [CS_SECTION_LRT], { merge: ["A8:N8"] })
    pushCover([null, null, null, null, null, null, null, null, null, null, null, null, "单位：吨、元"], Array(14).fill(CS_UNIT), { merge: ["M9:N9"] })
    pushCover(["类别", null, "数量", null, "金额", null, "月平均", null, null, null, "季平均", null, null, null], Array(14).fill(CS_HEAD), {
      merge: ["A10:B11", "C10:D11", "E10:F11", "G10:J10", "K10:N10"],
    })
    pushCover([null, null, null, null, null, null, "数量", null, "金额", null, "数量", null, "金额"], Array(14).fill(CS_HEAD), {
      merge: ["G11:H11", "I11:J11", "K11:L11", "M11:N11"],
    })
    cats.forEach((c, i) => {
      const r = 12 + i
      const sub = subRow.get(normalizeCategoryName(c.name))
      const cc = catCached[i]
      const qtyCell = (v: number) => (sub === undefined ? v : { f: `明细!K${sub}`, v })
      const amtCell = (v: number) => (sub === undefined ? v : { f: `明细!L${sub}`, v })
      pushCover([
        c.name,
        null,
        qtyCell(cc.qty),
        null,
        amtCell(cc.amount),
        null,
        { f: `SUM(C${r}/12)`, v: cc.mQty },
        null,
        { f: `SUM(E${r}/12)`, v: cc.mAmt },
        null,
        { f: `SUM(C${r}/4)`, v: cc.qQty },
        null,
        { f: `SUM(E${r}/4)`, v: cc.qAmt },
      ], [CS_TEXT, null, CS_NUM, null, CS_NUM, null, CS_NUM, null, CS_NUM, null, CS_NUM, null, CS_NUM], {
        merge: spanPairs(r),
      })
    })
    pushCover([
      "合计",
      null,
      { f: `SUM(C12:C${totalRow - 1})`, v: coverTotal.qty },
      null,
      { f: `SUM(E12:E${totalRow - 1})`, v: coverTotal.amount },
      null,
      { f: `SUM(G12:G${totalRow - 1})`, v: coverTotal.qty / 12 },
      null,
      { f: `SUM(I12:I${totalRow - 1})`, v: coverTotal.amount / 12 },
      null,
      { f: `SUM(K12:K${totalRow - 1})`, v: coverTotal.qty / 4 },
      null,
      { f: `SUM(M12:M${totalRow - 1})`, v: coverTotal.amount / 4 },
    ], [CS_HEAD, null, CS_BOLD_NUM, null, CS_BOLD_NUM, null, CS_BOLD_NUM, null, CS_BOLD_NUM, null, CS_BOLD_NUM, null, CS_BOLD_NUM], {
      merge: spanPairs(totalRow),
    })

    // 三、编制说明：结构对齐正式版（1、销售计划总量小表 + 2–5 条说明 + 结尾段 + 落款），
    // 文案不出现「自动生成 / 草案」等字眼。
    const instructionTitleRow = coverRows.length + 1
    pushCover(["三、编制说明"], [CS_SECTION], { merge: [`A${instructionTitleRow}:N${instructionTitleRow}`] })
    const salesTitleRow = coverRows.length + 1
    pushCover([`1、${year}年产品销售计划总量：`], [CS_NOTE], { merge: [`A${salesTitleRow}:N${salesTitleRow}`] })
    const salesSummary =
      rebuild?.salesPlanSummary ?? salesPlanCoverSummary(DEFAULT_SALES_PLAN_CATEGORIES)
    const fmtVolume = (n: number) =>
      Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })
    const salesHeadRow = coverRows.length + 1
    pushCover(["产品名称", null, "焊条", null, "焊丝", null, "焊带、焊剂", null, "有色", null, "合计", null, "备注"], Array(14).fill(CS_HEAD), {
      merge: spanPairs(salesHeadRow),
    })
    const salesValueRow = coverRows.length + 1
    pushCover([
      "数量(吨)",
      null,
      salesSummary.electrode,
      null,
      salesSummary.wire,
      null,
      `${fmtVolume(salesSummary.strip)}、${fmtVolume(salesSummary.flux)}`,
      null,
      salesSummary.nonferrous,
      null,
      { f: `SUM(C${salesValueRow}:J${salesValueRow})`, v: salesSummary.total },
      null,
      null,
    ], [CS_TEXT, null, CS_NUM, null, CS_NUM, null, CS_TEXT, null, CS_NUM, null, CS_NUM, null, CS_TEXT], {
      merge: spanPairs(salesValueRow),
    })
    const note2Row = coverRows.length + 1
    pushCover(["2、需要量：根据销售计划中各种焊条、焊丝品种、规格数量，按现行“配方”结合实际消耗数量综合计算的。"], [CS_NOTE_TOP], {
      merge: [`A${note2Row}:N${note2Row}`],
    })
    const note3Row = coverRows.length + 1
    pushCover(["3、价格：含税到厂（站），以现执行价结合市场预期为基础，综合平衡而编制的。"], [CS_NOTE], {
      merge: [`A${note3Row}:N${note3Row}`],
    })
    const note4Row = coverRows.length + 1
    pushCover([`4、月、季采购数量、金额：按${year}年全年平均计，供参考。实际采购根据生产、销售、市场情况，按“月采购计划”经审批后执行。`], [CS_NOTE], {
      merge: [`A${note4Row}:N${note4Row}`],
    })
    const note5Row = coverRows.length + 1
    pushCover(["5、价格以历史实际采购加权均价为基础测算；实际采购以“月采购计划”审批结果为准。"], [CS_NOTE], {
      merge: [`A${note5Row}:N${note5Row}`],
    })
    const closingRow = coverRows.length + 1
    pushCover([`    ${year}年，本中心将在公司领导和各部门的支持和配合下，根据需求、市场情况、内控制度要求、领导指示等，积极开拓采购渠道，采用不同的采购方式，努力降低采购成本，完成当期采购任务，确保公司生产经营正常运行。`], [CS_SECTION], {
      height: 58.5,
      merge: [`A${closingRow}:N${closingRow}`],
    })
    pushCover([], [])
    const signatureRow = coverRows.length + 1
    pushCover([null, null, null, null, null, null, null, null, "编制：物资采购中心"], [null, null, null, null, null, null, null, null, CS_SIGN], {
      merge: [`I${signatureRow}:N${signatureRow}`],
    })
    const dateRow = coverRows.length + 1
    pushCover([null, null, null, null, null, null, null, null, exportDate], [null, null, null, null, null, null, null, null, CS_SIGN], {
      merge: [`I${dateRow}:N${dateRow}`],
    })
    pushCover([], [])

    // 合并区域内每格补齐左上角样式（Excel 原生文件即如此），避免合并区边框/对齐缺边。
    const colIdx = (letters: string) =>
      [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
    for (const range of coverMerges) {
      const [from, to] = range.split(":")
      const a = /^([A-Z]+)(\d+)$/.exec(from)
      const b = /^([A-Z]+)(\d+)$/.exec(to)
      if (!a || !b) continue
      const c0 = colIdx(a[1])
      const r0 = Number(a[2]) - 1
      const c1 = colIdx(b[1])
      const r1 = Number(b[2]) - 1
      const base = coverStyles[r0]?.[c0]
      if (base === null || base === undefined) continue
      for (let r = r0; r <= r1; r++) {
        if (!coverStyles[r]) coverStyles[r] = []
        for (let c = c0; c <= c1; c++) {
          if (coverStyles[r][c] === null || coverStyles[r][c] === undefined) {
            coverStyles[r][c] = base
          }
        }
      }
    }

    const cover: Sheet = {
      name: "计划封面",
      freeze: 0,
      widths: [9, 13, 9, 9.5, 12.1, 12.1, 9, 9, 12.1, 12.1, 9, 9, 12.1, 12.1],
      rows: coverRows,
      rowHeights: coverHeights,
      merges: coverMerges,
      cellStyles: coverStyles,
      pageSetup: {
        paperSize: 9,
        orientation: "landscape",
        margins: {
          left: 1.63888888888889,
          right: 0.259027777777778,
          top: 0.21875,
          bottom: 0.338888888888889,
          header: 0.138888888888889,
          footer: 0.138888888888889,
        },
      },
    }

    // ── 明细：标题 / 单位 / 三行表头 / 类别汇总行 / 季度数量+金额交错（表头对齐 2026 原表） ──
    const detailRows: Sheet["rows"] = [
      [`表2：${year}年原辅材料需要平衡计划表`, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
      ["单位：吨、元", null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
      ["序号", "类别", "名称", "型号规格、产地", "单位", `${year}计划价格`,
        `${year}年`, null, null, "期末库存", `${year}年分季度采购`,
        null, null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null,
        "需要数量", "合理储备数量", "合计", null, "合计", null,
        "一季度", null, "二季度", null, "三季度", null, "四季度", null],
      [null, null, null, null, null, null, null, null, null, null,
        "采购数量", "金额", "采购数量", "金额", "采购数量", "金额",
        "采购数量", "金额", "采购数量", "金额"],
    ]
    const detailStyles: (number | undefined)[][] = [
      [1], [9], [3], [3], [3],
    ]
    // 每个分类汇总行的行号与各数值列缓存值，最后一行「总计」只加总这些汇总行（不双计明细）
    const categorySummaryRows: { row: number; cached: Record<string, number> }[] = []
    for (const [category, group] of grouped) {
      // 明细写公式（用户要"能改能算"）：改一个需要数量，合计 / 采购数量 / 金额 / 季度金额跟着重算。
      // 合计 = 需要 + 储备；采购数量 = 需求<=0 时 0，否则 MAX(0, 合计 − 期末库存)（与 purchaseOf 同口径）；
      // 金额 = 采购数量 × 计划价格；季度金额 = 季度数量 × 计划价格。季度数量按采购数量均分写入值（公式只算季度金额）。
      // 缓存值 v 只是 Excel 打开前先显示的数，改完输入后 Excel 会用公式重算。
      const startRow = detailRows.length + 1
      for (const d of group) {
        const r = detailRows.length + 1
        const c = rowCalc(d)
        detailRows.push([
          d.no, d.category, d.name, d.spec, d.unit, c.price,
          c.need, c.reserve, { f: `G${r}+H${r}`, v: c.total }, c.stock,
          { f: `IF(G${r}<=0,0,MAX(0,I${r}-J${r}))`, v: c.qty },
          c.noPrice ? c.amount : { f: `K${r}*F${r}`, v: c.amount },
          c.q1, { f: `M${r}*F${r}`, v: c.q1Amount },
          c.q2, { f: `O${r}*F${r}`, v: c.q2Amount },
          c.q3, { f: `Q${r}*F${r}`, v: c.q3Amount },
          c.q4, { f: `S${r}*F${r}`, v: c.q4Amount },
        ])
        detailStyles.push(/^(未匹配|草案保留)/.test(String(d.source || "")) ? DETAIL_STYLE_UNMATCHED : DETAIL_STYLE)
      }
      // 汇总行：每个数值列 SUM 它管的那些明细行（不再写死数），合计列 = 需要汇总 + 储备汇总。
      const endRow = detailRows.length
      const g = (pick: (c: ReturnType<typeof rowCalc>) => number) =>
        group.reduce((t, d) => t + pick(rowCalc(d)), 0)
      const sumNeed = g((c) => c.need)
      const sumReserve = g((c) => c.reserve)
      const cached: Record<string, number> = {
        G: sumNeed,
        H: sumReserve,
        I: sumNeed + sumReserve,
        J: g((c) => c.stock),
        K: g((c) => c.qty),
        L: g((c) => c.amount),
        M: g((c) => c.q1),
        N: g((c) => c.q1Amount),
        O: g((c) => c.q2),
        P: g((c) => c.q2Amount),
        Q: g((c) => c.q3),
        R: g((c) => c.q3Amount),
        S: g((c) => c.q4),
        T: g((c) => c.q4Amount),
      }
      const sumCell = (col: string) => ({
        f: `SUM(${col}${startRow}:${col}${endRow})`,
        v: cached[col],
      })
      detailRows.push([
        null, `${category} 汇总`, null, null, null, null,
        sumCell("G"), sumCell("H"), sumCell("I"), sumCell("J"), sumCell("K"),
        sumCell("L"), sumCell("M"), sumCell("N"), sumCell("O"), sumCell("P"),
        sumCell("Q"), sumCell("R"), sumCell("S"), sumCell("T"),
      ])
      categorySummaryRows.push({ row: detailRows.length, cached })
      // 20 列：6 个文本列（序号..计划价格）+ 14 个数值列（需要..四季度金额）。
      detailStyles.push([6, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7])
    }
    // 明细最后一行「总计」（与 2026 原表一致）：只把各分类汇总行的对应单元格相加，
    // 不直接 SUM 明细行以免与分类汇总重复计算；公式与缓存值同步，样式同分类汇总行。
    const totalCols = ["G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T"] as const
    const totalCell = (col: string) => ({
      f: categorySummaryRows.map((item) => `${col}${item.row}`).join("+"),
      v: categorySummaryRows.reduce((sum, item) => sum + item.cached[col], 0),
    })
    detailRows.push([
      null, "总计", null, null, null, null,
      ...totalCols.map((col) => totalCell(col)),
    ])
    detailStyles.push([6, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7])

    const detail: Sheet = {
      name: "明细",
      freeze: 5,
      widths: [8, 14, 26, 26, 8, 14, 14, 14, 14, 14, 14, 16,
        14, 16, 14, 16, 14, 16, 14, 16],
      rows: detailRows,
      merges: [
        "A1:T1", "A2:T2",
        "A3:A5", "B3:B5", "C3:C5", "D3:D5", "E3:E5", "F3:F5",
        "G3:I3", "G4:G5", "H4:H5", "I4:I5",
        "J3:J5",
        "K3:T3",
        "K4:L4", "M4:N4", "O4:P4", "Q4:R4", "S4:T4",
      ],
      cellStyles: detailStyles,
    }

    const bytes = buildXlsxBytes([cover, detail])
    const url = URL.createObjectURL(
      new Blob([bytes.buffer as ArrayBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      })
    )
    const link = document.createElement("a")
    link.href = url
    link.download = `年度采购计划-${year}.xlsx`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      {!plan || !kpi ? (
        <Frame dense spacing="default" className="@container w-full min-w-0">
          <FrameHeader>
            <div className="flex min-w-0 items-center gap-2.5">
              <IconTile size="sm" aria-hidden="true">
                <ClipboardList />
              </IconTile>
              <FrameTitle>{year} 年采购计划</FrameTitle>
            </div>
          </FrameHeader>
          <FramePanel>
            <Empty className="py-16">
              <EmptyHeader>
                <EmptyTitle>
                  {year === 2027 && !rebuild
                    ? "暂无 2027 年计划数据"
                    : `暂无 ${year} 年计划`}
                </EmptyTitle>
                <EmptyDescription>
                  {year === 2027 && !rebuild
                    ? "当前未能获取计划数据（可能业务库为空或 NC 桥暂未连通），请确认数据源后刷新重试。"
                    : "当前只有 2027 年重建方案，请切回 2027 年查看。"}
                </EmptyDescription>
              </EmptyHeader>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {year === 2027 && !rebuild ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      window.location.reload()
                    }}
                  >
                    刷新重试
                  </Button>
                ) : (
                  YEAR_OPTIONS.map((option) => (
                    <Button
                      key={option}
                      type="button"
                      size="sm"
                      variant={option === year ? "default" : "outline"}
                      onClick={() => {
                        setYear(option)
                      }}
                    >
                      {option} 年
                    </Button>
                  ))
                )}
              </div>
            </Empty>
          </FramePanel>
        </Frame>
      ) : (
        <>
          {/* 1. 年度计划概览：ReUI chart-15 四卡（季度趋势取明细 q1~q4 真值） */}
          <KpiChart
            periods={[{ value: String(year), label: `${year} 年` }]}
            selectedPeriod={String(year)}
            metricsByPeriod={{ [year]: metricItems }}
            showPeriodTabs={false}
            footerExtra={
              <div className="flex flex-wrap items-center gap-2">
              <Select
                value={String(year)}
                onValueChange={(value: string | null) => {
                  if (value === null) return
                  const next = Number(value)
                  if (PLAN_YEARS.includes(next as (typeof PLAN_YEARS)[number])) setYear(next)
                }}
              >
                <SelectTrigger
                  aria-label="计划年度"
                  className="h-8 min-w-0 border-0 bg-transparent px-1 text-xs tabular-nums shadow-none dark:bg-transparent dark:hover:bg-transparent sm:h-7 sm:min-w-20 sm:border sm:px-3 sm:dark:bg-input/30 sm:dark:hover:bg-input/50"
                >
                  <span>{year} 年</span>
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {[...PLAN_YEARS].reverse().map((option) => (
                      <SelectItem key={option} value={String(option)}>
                        {option} 年
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
                {year === 2027 && canUpload ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label="上传销售计划"
                    title="上传销售计划"
                    className="h-8 w-8 justify-center px-0 sm:w-auto sm:justify-start sm:border sm:border-input sm:px-3"
                    disabled={!plan || salesBusy}
                    onClick={() => setSalesDialogOpen(true)}
                  >
                    {salesBusy ? (
                      <Spinner aria-hidden="true" />
                    ) : (
                      <UploadIcon aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">
                      {salesBusy ? "处理中…" : "上传销售计划"}
                    </span>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label="导出 Excel"
                  title="导出 Excel"
                  className="h-8 w-8 justify-center px-0 sm:border sm:border-input sm:px-3 sm:justify-start"
                  disabled={!plan}
                  onClick={exportXlsx}
                >
                  <DownloadIcon aria-hidden="true" />
                  <span className="hidden sm:inline">导出 Excel</span>
                </Button>
              </div>
            }
          />

          {/* 2. 分类汇总：官方 chart-54 整块，只接我们的数据 */}
          {/* 调用层放开官方 max-w-4xl，让三块模块宽度对齐（不改官方文件） */}
          {year === 2024 ? (
            <div className="text-muted-foreground py-6 text-sm">暂无 2024 年计划数据（无对应 Excel）。</div>
          ) : (
            <Chart27 data={chartData} amountColumns compactHeader />
          )}

          {/* 3. 计划明细：官方 data-grid-expansion-2，父行=类别、子行=物料 */}
          <DataGrid2 lines={lines} summaryMode="plan" showShareRing={false} />

        </>
      )}
      {canUpload ? (
        <PlanSalesUploadDialog
          open={salesDialogOpen}
          onOpenChange={setSalesDialogOpen}
          onBusyChange={setSalesBusy}
        />
      ) : null}
    </div>
  )
}
