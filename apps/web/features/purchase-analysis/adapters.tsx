import {
  CircleDollarSignIcon,
  FileTextIcon,
  PercentIcon,
  SignatureIcon,
} from "lucide-react"

import type { AgentRow } from "@/components/blocks/dashboard-4/components/dashboard"
import type { AgentTone } from "@/components/blocks/dashboard-4/components/data"
import type {
  InventoryMetric,
  MetricTone,
} from "@/components/blocks/chart-1/components/data"

import type { PurchaseAnalysis, PurchaseGroupRow } from "@/lib/purchase-analysis"
import { SUMMARY_KEY } from "@/components/blocks/data-grid-expansion-2/components/data"

/**
 * 把本库数据适配成 ReUI 模块要的 demo 形状。
 *
 * ⛔ 只做字段映射，不碰模块的任何 className / 尺寸 / 变体。
 * ⛔ 适配不到的量（如「通话时长」）一律填 0 —— 不编数。
 */
const WAN = 100 * 10000
const wan = (cents: number) => Math.round(cents / WAN)

/** ReUI 排行卡的色相集，按行序循环（模块原本就是这么给 agent 配色的）。 */
const TONES: AgentTone[] = [
  "blue",
  "violet",
  "amber",
  "emerald",
  "rose",
  "cyan",
  "indigo",
]

/** 供应商排行 → dashboard-4「Most Called Agents」的 rows。金额单位：万元。 */
export function toSupplierRows(
  suppliers: PurchaseGroupRow[],
  limit = 10
): AgentRow[] {
  const head = suppliers.slice(0, limit)
  const top = head[0]?.cents ?? 0

  return head.map((row, index) => ({
    agent: {
      id: row.name,
      name: row.name,
      group: "support",
      tone: TONES[index % TONES.length],
      dailyCalls: 0,
      avgTalkSeconds: 0,
      creditsPerMinute: 0,
      llmCostPerMinute: 0,
    },
    calls: wan(row.cents),
    share: row.share,
    barPercent: top > 0 ? (row.cents / top) * 100 : 0,
  }))
}

/* ────────────────────────── 顶部四格 KPI ────────────────────────── */

const ICON_CLASS = "text-muted-foreground size-4 shrink-0"

const sum = (values: number[]) => values.reduce((acc, value) => acc + value, 0)

const momPct = (values: number[]): number | null => {
  if (values.length < 2) return null
  const prev = values[values.length - 2]
  const last = values[values.length - 1]
  if (!prev) return null
  return ((last - prev) / Math.abs(prev)) * 100
}

/**
 * 环比要排除「残缺末月」：当月账单只导入了零星几张时，行数会断崖式低于
 * 上月（如 12 月 23 行 vs 11 月 2215 行），拿它算环比会得到 -92% 这种假象。
 * 判据：末月行数 < 上月 10% 即视为未导入完，退回用倒数第二月做末点。
 * 只用于四卡环比，不改 KPI 总量与趋势图口径。
 */
const dropIncompleteTail = <T extends { rows: number }>(rows: T[]): T[] => {
  if (rows.length < 2) return rows
  const last = rows[rows.length - 1]
  const prev = rows[rows.length - 2]
  if (prev.rows > 0 && last.rows < prev.rows * 0.1) return rows.slice(0, -1)
  return rows
}

const deltaText = (value: number | null, suffix: string) =>
  value == null ? "" : `${value >= 0 ? "+" : ""}${value.toFixed(1)}${suffix}`

const toneOf = (value: number | null): MetricTone =>
  value == null ? "neutral" : value >= 0 ? "positive" : "negative"

/** 期间页签：按最近 N 个月切片，label 直接写清楚是几个月。 */
const PERIOD_SLICES = [
  { value: "12m", label: "近 12 月", months: 12 },
  { value: "6m", label: "近 6 月", months: 6 },
  { value: "3m", label: "近 3 月", months: 3 },
]

/**
 * 采购分析 → chart-1 顶部四格。
 *
 * 四个指标全部有真实月度序列，迷你趋势线才画得出来：
 * 合同签约额 / 发票开具额 / 开票率 / 合同份数。
 * ⛔ 「供应商数」没有按月序列（台账表没这维聚合），所以不放在这四格里，
 *    改用同样真实的「合同份数」。
 */
export function toKpiPeriods(analysis: PurchaseAnalysis) {
  const metricsByPeriod: Record<string, InventoryMetric[]> = {}
  const summariesByPeriod: Record<string, string> = {}

  for (const period of PERIOD_SLICES) {
    const rows = analysis.trend.slice(-period.months)
    // 环比末点剔除残缺月；KPI 总量仍用全部 rows，口径不变。
    const deltaRows = dropIncompleteTail(rows)
    const totalSeries = rows.map((row) => row.amount)
    const netSeries = rows.map((row) => row.net)
    const taxSeries = rows.map((row) => row.tax)
    const rowSeries = rows.map((row) => row.rows)
    const deltaTotal = deltaRows.map((row) => row.amount)
    const deltaNet = deltaRows.map((row) => row.net)
    const deltaTax = deltaRows.map((row) => row.tax)
    const deltaRowCount = deltaRows.map((row) => row.rows)

    const total = sum(totalSeries)
    const net = sum(netSeries)
    const tax = sum(taxSeries)
    const rowCount = sum(rowSeries)
    const netPct = total > 0 ? (net / total) * 100 : null
    const taxPct = net > 0 ? (tax / net) * 100 : null
    const perDoc = analysis.kpi.docCount > 0 ? analysis.kpi.perDoc : 0

    // 迷你趋势线也用剔除未完月的序列，避免末端断崖；KPI 数值仍取全额。
    const spark = (values: number[]) =>
      deltaRows.map((row, index) => ({
        marker: row.label || `M${index + 1}`,
        value: values[index],
      }))

    metricsByPeriod[period.value] = [
      {
        id: "total",
        label: "采购额",
        unit: "万元",
        value: total.toLocaleString("zh-CN"),
        delta: deltaText(momPct(deltaTotal), "%"),
        tone: toneOf(momPct(deltaTotal)),
        summary: "价税合计 · 环比",
        icon: <CircleDollarSignIcon className={ICON_CLASS} aria-hidden="true" />,
        chartData: spark(deltaTotal),
      },
      {
        id: "net",
        label: "无税金额",
        unit: "万元",
        value: net.toLocaleString("zh-CN"),
        delta: deltaText(momPct(deltaNet), "%"),
        tone: toneOf(momPct(deltaNet)),
        summary: netPct == null ? "不含税口径" : `不含税口径 · 占采购额 ${netPct.toFixed(1)}%`,
        icon: <FileTextIcon className={ICON_CLASS} aria-hidden="true" />,
        chartData: spark(deltaNet),
      },
      {
        id: "tax",
        label: "税额",
        unit: "万元",
        value: tax.toLocaleString("zh-CN"),
        delta: deltaText(momPct(deltaTax), "%"),
        tone: toneOf(momPct(deltaTax)),
        summary: taxPct == null ? "价税合计 − 无税" : `价税合计 − 无税 · 有效税率 ${taxPct.toFixed(1)}%`,
        icon: <PercentIcon className={ICON_CLASS} aria-hidden="true" />,
        chartData: spark(deltaTax),
      },
      {
        id: "rows",
        label: "发票明细条数",
        unit: "条",
        value: rowCount.toLocaleString("zh-CN"),
        delta: deltaText(momPct(deltaRowCount), "%"),
        tone: toneOf(momPct(deltaRowCount)),
        summary: `共 ${analysis.kpi.docCount.toLocaleString("zh-CN")} 张发票 · ${perDoc.toLocaleString("zh-CN")} 万/张`,
        icon: <SignatureIcon className={ICON_CLASS} aria-hidden="true" />,
        chartData: spark(deltaRowCount),
      },
    ]

    summariesByPeriod[period.value] =
      `${analysis.year} 年最近 ${period.months} 个月 · 采购额 ${total.toLocaleString("zh-CN")} 万 · 明细 ${rowCount.toLocaleString("zh-CN")} 条`
  }

  return {
    periods: PERIOD_SLICES.map(({ value, label }) => ({ value, label })),
    metricsByPeriod,
    summariesByPeriod,
  }
}

/* ──────────────── 第二行左：品类构成环形 ──────────────── */

/**
 * 采购分析 → chart-27「品类构成」。
 *
 * 三个期间各自算：**金额前 10 个根分类**（与老项目 ptCatTop 同口径：按金额降序、
 * 排除「其他/其它/未分类」桶），上一期的同名品类金额也按真实数据取，不是 0 占位。
 * 2026 全量真实数据里「化工原料」(18) 排第 9、「有色金属」(13) 排第 10，正好落在 Top10，
 * 所以按金额降序扩到 10 类即可，不做特殊插入（老板要求这两类进图）。
 * ⛔ 图与中心总额必须共用这同一份 Top10：total / previousTotal 都取这 10 类的万元合计，
 *    不是全品类总额——否则甜甜圈占比合计不足 100%，中心数字与圈对不上（老项目注释
 *    「与 KPI 共用 ptCatTop，口径必须一致」）。第一行「采购概览」卡是另一张卡，仍走全品类。
 * key 只做唯一标识（按金额序），chart-27 的着色按数组下标取色，与 key 无关。
 * ⛔ trend.amount 已经是万元，不要再除一次；categoryTrend 的 cents 是「分」，要转。
 */
export function toCategoryPeriods(analysis: PurchaseAnalysis) {
  const periods = PERIOD_SLICES.map((period) => ({
    value: period.value,
    label: period.label,
    caption: `最近 ${period.months} 个月`,
    previous: `前 ${period.months} 个月`,
  }))

  const inflows: Record<
    string,
    {
      total: number
      previousTotal: number
      sources: {
        key: string
        name: string
        amount: number
        previous: number
      }[]
    }
  > = {}

  for (const period of PERIOD_SLICES) {
    const rows = analysis.trend.slice(-period.months)
    // 去年**同月份**：按月份对齐，不是把去年最后 N 个月直接拿来比
    // （今年只到 11 月时，去年最后的 N 个月会落到 8~12 月，比错期）。
    const monthSet = new Set(rows.map((row) => row.key.slice(5)))
    const prevRows = analysis.trendPrev.filter((row) =>
      monthSet.has(row.key.slice(5))
    )
    const collect = (
      subset: typeof rows,
      source: Record<string, { name: string; cents: number }[]>
    ) => {
      const map = new Map<string, number>()
      for (const row of subset) {
        for (const item of source[row.key] ?? []) {
          map.set(item.name, (map.get(item.name) ?? 0) + item.cents)
        }
      }
      return map
    }

    const current = collect(rows, analysis.categoryTrend)
    const before = collect(prevRows, analysis.categoryTrendPrev)
    // 老项目 ptCatTop：先排除「其他/其它/未分类」桶，再按金额降序取前 10 个根分类。
    // ⛔ 必须在 slice 之前 filter，否则这些桶挤进 Top10 会占掉真实品类的位子。
    const rankedAll = [...current.entries()]
      .filter(
        ([name]) =>
          name && name.trim() && !/^(其他|其它|未分类)$/.test(name.trim())
      )
      .sort((a, b) => b[1] - a[1])
    const head = rankedAll.slice(0, 10)
    const rest = rankedAll.slice(10)

    const sources = head.map(([name, cents], index) => ({
      key: `source-${index}`,
      name,
      amount: wan(cents),
      previous: wan(before.get(name) ?? 0),
    }))
    // Top10 之后的品类聚成「其他 N 类」兜底，圆环凑满 100%，中心数字与
    // KPI 采购额同口径（不再少一截尾巴）。
    if (rest.length > 0) {
      sources.push({
        key: "source-other",
        name: `其他 ${rest.length} 类`,
        amount: wan(rest.reduce((acc, [, cents]) => acc + cents, 0)),
        previous: wan(
          rest.reduce((acc, [name]) => acc + (before.get(name) ?? 0), 0)
        ),
      })
    }
    // 中心数字 = 全部品类合计（含「其他」），与 KPI 卡采购额对齐。
    const total = sum(sources.map((source) => source.amount))
    const previousTotal = sum(sources.map((source) => source.previous))

    inflows[period.value] = { total, previousTotal, sources }
  }

  return { periods, inflows }
}

/* ──────────────── 第二行右：月度趋势 ──────────────── */

/**
 * 采购分析 → chart-4 的单线趋势（月度采购额，万元）。
 *
 * 模块原本画的是「每日收盘余额」，这里把每个点放在**该月 1 号**，
 * 纵轴与 tooltip 的金额单位已改成万元。
 * ⛔ average 是整段的均值（模块按它在图上画一条均值线），不是逐点均值。
 */
export function toTrendSeries(analysis: PurchaseAnalysis) {
  const rows = analysis.trend
  if (rows.length === 0) return []

  const average = sum(rows.map((row) => row.amount)) / rows.length
  const first = rows[0].amount
  const peak = rows.reduce((best, row) => (row.amount > best.amount ? row : best), rows[0])
  const trough = rows.reduce((worst, row) => (row.amount < worst.amount ? row : worst), rows[0])

  return rows.map((row, index) => {
    const [yearText, monthText] = row.key.split("-")
    const time = Date.UTC(Number(yearText), Number(monthText) - 1, 1)
    const prev = index > 0 ? rows[index - 1].amount : null

    return {
      key: `${row.key}-01`,
      time,
      balance: row.amount,
      // benchmark 走「上一个月」：模块拿它画一条对比虚线并算「对比上期」，
      // 留 0 会让对比结果变成 NaN。
      benchmark: prev ?? row.amount,
      average,
      dayChange: prev == null ? null : row.amount - prev,
      dayChangeRatio: prev ? row.amount / prev - 1 : null,
      sinceStart: row.amount - first,
      sinceStartRatio: first ? row.amount / first - 1 : 0,
      marker:
        row.key === peak.key
          ? ("high" as const)
          : row.key === trough.key
            ? ("low" as const)
            : null,
    }
  })
}

/* ──────────────── 第二行右：chart-52 月度趋势 ──────────────── */

/**
 * 采购分析 → chart-52「月度采购额」的 MonthLeads[]。
 *
 * chart-52 的 prior 是**去年同月**（按月份对齐），current/prior 都已是万元。
 * ⛔ toTrendSeries 的 benchmark 是「上一个月」，不是去年同月，不能直接喂给
 *    chart-52，所以这里从 analysis.trendPrev 按月份另取。
 */
export function toMonthLeads(analysis: PurchaseAnalysis) {
  const currentYear = Number(analysis.year) || 0
  const priorByMonth = new Map(
    analysis.trendPrev.map((row) => [row.key.slice(5), row.amount])
  )
  return {
    data: analysis.trend.map((row) => {
      const month = Number(row.key.slice(5))
      return {
        month: `${month}月`,
        name: `${analysis.year}年${month}月`,
        current: row.amount,
        prior: priorByMonth.get(row.key.slice(5)) ?? 0,
      }
    }),
    years: { current: currentYear, prior: currentYear - 1 },
  }
}

/* ──────────────── 第二行右：chart-6 采购概览指标 ──────────────── */

/**
 * 采购分析 → chart-6「采购概览指标」的 PurchaseChartData。
 *
 * 两张有真值的卡：发票条数取 analysis.kpi.rowCount（明细行数，不是发票张数），
 * 采购额取 analysis.kpi.total（万元）；同比只对齐当期实际出现的去年同月，
 * 和 toMonthLeads / toCategoryPeriods 的口径一致。
 * ⛔ 活跃用户与 p95 延迟本库没有口径，adapter 不返回任何数，组件显「—」。
 */
export function toChart6Data(analysis: PurchaseAnalysis) {
  const currentYear = Number(analysis.year) || 0
  const previousByMonth = new Map(
    analysis.trendPrev.map((row) => [row.key.slice(5), row])
  )
  // 趋势线剔除未完月（如 12-04 的 12 月只有零星几张票），避免末端断崖；
  // KPI 总量 totalAmount 仍用 analysis.kpi.total 全额，口径不变。
  const plotTrend = dropIncompleteTail(analysis.trend)
  const rows = plotTrend.map((row) => {
    const month = Number(row.key.slice(5))
    const previous = previousByMonth.get(row.key.slice(5))
    return {
      // 每个点放在该月 1 号，X 轴用真实月份标签。
      day: Date.UTC(currentYear, month - 1, 1),
      label: `${analysis.year}年${month}月`,
      orders: row.rows,
      ordersPrevious: previous?.rows ?? 0,
      revenue: row.amount,
      revenuePrevious: previous?.amount ?? 0,
    }
  })

  const months = new Set(analysis.trend.map((row) => row.key.slice(5)))
  const alignedPrev = analysis.trendPrev.filter((row) =>
    months.has(row.key.slice(5))
  )

  return {
    periods: PERIOD_SLICES.map(({ value, label, months }) => ({
      value,
      label,
      months,
    })),
    rows,
    orderCount: analysis.kpi.rowCount,
    orderCountPrevious: sum(alignedPrev.map((row) => row.rows)),
    totalAmount: analysis.kpi.total,
    totalAmountPrevious: sum(alignedPrev.map((row) => row.amount)),
  }
}

/* ──────────────── 第三行：采购方式 → 品类下钻 ──────────────── */

/**
 * 采购分析 → data-grid-expansion-2 的全期汇总行。
 *
 * 父行 = 采购方式，子行 = 该方式下的品类；只出一个汇总点 actual=本期全年、
 * plan=上年全年。逐月趋势由上方 chart-1 / chart-6 承担，这里回答「构成」：
 * 各方式金额、占比、同比。数据取「方式×品类×月」真实金额，不做分摊。
 * ⛔ section 全部记 operating：模块的 All/Liquidity/Operating/Revenue/Funding
 *    是资金流水的分类，采购分析只有一个大类，塞进别的桶会让筛选出空表。
 */
export function toMethodLines(analysis: PurchaseAnalysis) {
  const months = analysis.trend.map((row) => row.key)
  // methodCategoryMonthly 覆盖上年同月（SQL 落到 prevYear-01），汇总层的 plan
  // 取全部上年同月之和；没有的月份记 0，由组件显示「—」，不编数。
  const prevMonth = (ym: string) =>
    `${Number(ym.slice(0, 4)) - 1}-${ym.slice(5)}`

  return analysis.methods.map((method) => {
    const byMonth = analysis.methodCategoryMonthly[method.name] ?? {}

    let actualCents = 0
    let planCents = 0
    const catTotals = new Map<string, number>()
    for (const ym of months) {
      const items = byMonth[ym] ?? []
      const prevItems = byMonth[prevMonth(ym)] ?? []
      actualCents += items.reduce((acc, item) => acc + item.cents, 0)
      planCents += prevItems.reduce((acc, item) => acc + item.cents, 0)
      for (const item of items) {
        catTotals.set(item.name, (catTotals.get(item.name) ?? 0) + item.cents)
      }
    }

    const children = [...catTotals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name]) => {
        let childActual = 0
        let childPlan = 0
        for (const ym of months) {
          const hit = (byMonth[ym] ?? []).find((item) => item.name === name)
          const prevHit = (byMonth[prevMonth(ym)] ?? []).find((item) => item.name === name)
          childActual += hit?.cents ?? 0
          childPlan += prevHit?.cents ?? 0
        }
        return {
          id: `${method.name}__${name}`,
          label: name,
          section: "operating" as const,
          // 子行占比口径：该品类在该采购方式金额中的份额（不是全表占比）。
          share: actualCents > 0 ? (childActual / actualCents) * 100 : 0,
          values: {
            [SUMMARY_KEY]: {
              actual: wan(childActual),
              plan: wan(childPlan),
            },
          },
        }
      })

    return {
      id: method.name,
      label: method.name,
      section: "operating" as const,
      values: {
        [SUMMARY_KEY]: {
          actual: wan(actualCents),
          plan: wan(planCents),
        },
      },
      share: method.share,
      children,
    }
  })
}
