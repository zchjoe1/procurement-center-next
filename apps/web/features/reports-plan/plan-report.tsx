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
import { Badge } from "@/components/reui/badge"
import { Spinner } from "@/components/ui/spinner"
import {
  Frame,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import {
  CircleDollarSign,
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
import { Chart as KpiChart } from "@/components/blocks/chart-1/components/chart"
import type { InventoryMetric } from "@/components/blocks/chart-1/components/data"

import {
  actualAmountOf,
  kpiOf,
  num,
  normalizeCategoryName,
  yi,
} from "./plan-data"
import { PLAN_YEARS, type PlanDetail } from "./data/annual-plans"
import type { RebuildPlanData } from "./rebuild-plan-data"
import { annualPlanFromRebuild, splitQuarters } from "./rebuild-plan-view"
import { toRebuildCategoryPeriods } from "./rebuild-chart-data"
import { buildXlsxBytes, type Sheet } from "./xlsx-export"
import { ACTUAL_BY_CATEGORY_YUAN } from "./data/plan-actuals"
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
  canUpload = false,
}: {
  initialData: RebuildPlanData | null
  canUpload?: boolean
}) {
  const [year, setYear] = useState(2027)
  const [salesDialogOpen, setSalesDialogOpen] = useState(false)
  const [salesBusy, setSalesBusy] = useState(false)
  // 数据由路由页在服务端取好后传入，打开页面即带数据（与库存页/日报页一致）
  const rebuild = initialData

  const plan = useMemo(() =>
    year === 2027 && rebuild ? annualPlanFromRebuild(rebuild) : null
  , [year, rebuild])
  const kpi = useMemo(() => (plan ? kpiOf(plan) : null), [plan])
  const chartData = useMemo(() =>
    rebuild && year === 2027 ? toRebuildCategoryPeriods(rebuild) : undefined
  , [rebuild, year])
  const metricItems = useMemo<InventoryMetric[]>(() => {
    if (!plan || !kpi) return []
    return [
      {
        id: "amount", label: "计划金额", unit: "", value: `${yi(plan.total)} 亿元`,
        delta: "", tone: "neutral", summary: "",
        icon: <CircleDollarSign className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />,
        chartData: [],
      },
      {
        id: "qty", label: "计划数量", unit: "", value: `${num(kpi.qty, 0)} 吨`,
        delta: "", tone: "neutral", summary: "采购量 = 需求 + 储备 − 库存",
        icon: <Layers3 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />,
        chartData: [],
      },
      {
        id: "rate", label: "完成率", unit: "", value: kpi.pct === null ? "—" : `${kpi.pct.toFixed(1)}%`,
        delta: "", tone: "neutral", summary: "该年度无实际采购数据",
        icon: <GaugeCircle className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />,
        chartData: [],
      },
      {
        id: "payment", label: "现款 / 承兑", unit: "", value: "—",
        delta: "", tone: "neutral", summary: "",
        icon: <Scale className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />,
        chartData: [],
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
    const actualByCategory = ACTUAL_BY_CATEGORY_YUAN[year] ?? {}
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
  }, [rows, year, plan])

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
    const note = plan.draft
      ? "2027 年计划为自动生成草案，价格按 2026 年实际采购加权均价。"
      : "价格：含税到厂（站），以现执行价结合市场预期为基础；月、季采购数量与金额按全年平均计，供参考。"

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

    // ── 计划封面：标题 / 资金 / 分类汇总 / 编制说明，合并单元格 + 表头样式 ──
    // 封面的分类汇总与合计都是公式：分类行引用明细表对应汇总行的数量/金额，月平均、季平均
    // 由数量/金额除以 12、4 得出，合计行 SUM 分类行，全年资金再引用合计行 —— 改明细，
    // 封面跟着动（不再写死数）。
    const catCached = cats.map((c) => {
      const key = normalizeCategoryName(c.name)
      const qty = catQty.get(key) ?? ri(c.qty)
      const amount = catAmt.get(key) ?? ri(c.amount)
      return { qty, amount, mQty: Math.round(qty / 12), mAmt: Math.round(amount / 12),
        qQty: Math.round(qty / 4), qAmt: Math.round(amount / 4) }
    })
    const coverTotal = catCached.reduce(
      (t, c) => ({ qty: t.qty + c.qty, amount: t.amount + c.amount,
        mQty: t.mQty + c.mQty, mAmt: t.mAmt + c.mAmt,
        qQty: t.qQty + c.qQty, qAmt: t.qAmt + c.qAmt }),
      { qty: 0, amount: 0, mQty: 0, mAmt: 0, qQty: 0, qAmt: 0 }
    )
    const coverRows: Sheet["rows"] = [
      [`${company}${year}年物资供应（采购）计划`],
      [`一、${year}年物资供应（采购）资金（元）：`, null, null, null, null, "单位：元"],
      [],
      ["全年", null, "月平均", null, null, "备注", null],
      [{ f: `C${totalRow}`, v: coverTotal.amount }, null,
        { f: `E${totalRow}`, v: coverTotal.mAmt }, null, null,
        "明细详见：原辅材料需要平衡计划表", null],
      [null, null, "现款（预付款）", null, "承兑汇票", null, null],
      [null, null, plan.cash ?? "—", null, plan.acceptance ?? "—", null, null],
      [`二、${year}年物资采购分类汇总：`, null, null, null, null, "单位：吨、元"],
      [],
      ["类别", "数量", "金额", "月平均", null, "季平均", null],
      [null, null, null, "数量", "金额", "数量", "金额"],
      ...cats.map((c, i) => {
        const r = 12 + i
        const sub = subRow.get(normalizeCategoryName(c.name))
        const cached = catCached[i]
        if (sub === undefined) {
          return [c.name, cached.qty, cached.amount, cached.mQty, cached.mAmt, cached.qQty, cached.qAmt]
        }
        return [
          c.name,
          { f: `明细!K${sub}`, v: cached.qty },
          { f: `明细!L${sub}`, v: cached.amount },
          { f: `ROUND(B${r}/12,0)`, v: cached.mQty },
          { f: `ROUND(C${r}/12,0)`, v: cached.mAmt },
          { f: `ROUND(B${r}/4,0)`, v: cached.qQty },
          { f: `ROUND(C${r}/4,0)`, v: cached.qAmt },
        ]
      }),
      ["合计",
        { f: `SUM(B12:B${totalRow - 1})`, v: coverTotal.qty },
        { f: `SUM(C12:C${totalRow - 1})`, v: coverTotal.amount },
        { f: `SUM(D12:D${totalRow - 1})`, v: coverTotal.mQty },
        { f: `SUM(E12:E${totalRow - 1})`, v: coverTotal.mAmt },
        { f: `SUM(F12:F${totalRow - 1})`, v: coverTotal.qQty },
        { f: `SUM(G12:G${totalRow - 1})`, v: coverTotal.qAmt }],
    ]
    // 三、编制说明：按 2026 原表结构补齐；产品销售计划总量小表来自当前生效的 2027 销售计划
    // （旧快照没有 salesPlanSummary 字段时回退内置默认 13 类，不写死当前上传值）。
    const salesSummary =
      rebuild?.salesPlanSummary ?? salesPlanCoverSummary(DEFAULT_SALES_PLAN_CATEGORIES)
    const fmtVolume = (n: number) =>
      Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })
    const today = new Date()
    const exportDate = `${today.getFullYear()}.${today.getMonth() + 1}.${today.getDate()}`
    const instructionTitleRow = coverRows.length + 1
    coverRows.push(["三、编制说明"])
    const salesTitleRow = coverRows.length + 1
    coverRows.push([`1、${year}年产品销售计划总量：`])
    coverRows.push(["产品名称", "焊条", "焊丝", "焊带、焊剂", "有色", "合计", "备注"])
    coverRows.push([
      "数量(吨)",
      salesSummary.electrode,
      salesSummary.wire,
      `${fmtVolume(salesSummary.strip)}、${fmtVolume(salesSummary.flux)}`,
      salesSummary.nonferrous,
      salesSummary.total,
      null,
    ])
    const note2Row = coverRows.length + 1
    coverRows.push([
      "2、需要量：根据销售计划中各种焊条、焊丝品种、规格数量，按现行“配方”/单耗并结合 2024–2026 年出库结构核算。",
    ])
    const note3Row = coverRows.length + 1
    coverRows.push(["3、价格：按 2026 年实际采购加权均价。"])
    const note4Row = coverRows.length + 1
    coverRows.push([
      "4、月、季采购数量、金额：按全年平均折算，供参考；实际采购根据生产、销售、市场情况，按“月采购计划”经审批后执行。",
    ])
    const draftNoteRow = coverRows.length + 1
    coverRows.push([note])
    coverRows.push([])
    const signatureRow = coverRows.length + 1
    coverRows.push([null, null, null, null, "编制：物资采购中心", null, null])
    const dateRow = coverRows.length + 1
    coverRows.push([null, null, null, null, exportDate, null, null])
    const cover: Sheet = {
      name: "计划封面",
      freeze: 0,
      widths: [22, 16, 22, 16, 18, 26, 18],
      rows: coverRows,
      merges: [
        "A1:G1", "A4:B4", "C4:E4", "F4:G4", "A5:B5", "C5:D5", "F5:G5",
        "C6:D6", "E6:F6", "C7:D7", "E7:F7", "D10:E10", "F10:G10",
        `A${instructionTitleRow}:G${instructionTitleRow}`,
        `A${salesTitleRow}:G${salesTitleRow}`,
        `A${note2Row}:G${note2Row}`,
        `A${note3Row}:G${note3Row}`,
        `A${note4Row}:G${note4Row}`,
        `A${draftNoteRow}:G${draftNoteRow}`,
        `E${signatureRow}:G${signatureRow}`,
        `E${dateRow}:G${dateRow}`,
      ],
      cellStyles: [
        [1], [2], [], [3], [4], [3], [4], [2], [], [3], [3],
        ...cats.map(() => [5, 4, 4, 4, 4, 4, 4]),
        [6, 7, 7, 7, 7, 7, 7],
        [2],
        [5],
        [5, 5, 5, 5, 5, 5, 5],
        [5, 13, 13, 5, 13, 13, 5],
        [5],
        [5],
        [5],
        [5],
        [],
        [9],
        [9],
      ],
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
            <FrameTitle>{year} 年采购计划</FrameTitle>
          </FrameHeader>
          <FramePanel>
            <Empty className="py-16">
              <EmptyHeader>
                <EmptyTitle>暂无 {year} 年计划</EmptyTitle>
                <EmptyDescription>
                  当前只有 2027 年重建方案，请切回 2027 年查看。
                </EmptyDescription>
              </EmptyHeader>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {YEAR_OPTIONS.map((option) => (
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
                ))}
              </div>
            </Empty>
          </FramePanel>
        </Frame>
      ) : (
        <>
          {/* 1. 年度计划概览：采购分析同款 chart-1 点阵底纹四卡 */}
          <KpiChart
            periods={[{ value: String(year), label: `${year} 年` }]}
            selectedPeriod={String(year)}
            metricsByPeriod={{ [year]: metricItems }}
            summariesByPeriod={{ [year]: `${year} ${plan.draft ? "草案" : "正式版"}` }}
            title="年度计划概览"
            showPeriodTabs={false}
            headerExtra={
              <Badge variant={plan.draft ? "warning-light" : "success-light"} size="sm">
                {plan.draft ? "草案" : "正式版"}
              </Badge>
            }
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
                <SelectTrigger aria-label="计划年度" className="h-7 min-w-20 text-xs tabular-nums">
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
                    variant="outline"
                    disabled={!plan || salesBusy}
                    onClick={() => setSalesDialogOpen(true)}
                  >
                    {salesBusy ? (
                      <Spinner aria-hidden="true" />
                    ) : (
                      <UploadIcon aria-hidden="true" />
                    )}
                    {salesBusy ? "处理中…" : "上传销售计划"}
                  </Button>
                ) : null}
                <Button type="button" size="sm" variant="outline" disabled={!plan} onClick={exportXlsx}>
                  <DownloadIcon aria-hidden="true" />
                  导出 Excel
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
          <DataGrid2 lines={lines} summaryMode showShareRing={false} />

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
