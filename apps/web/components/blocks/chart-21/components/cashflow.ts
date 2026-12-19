import type {
  QualityBreakdown,
  QualityMonth,
} from "@/lib/quality-contract"

import {
  INFLOW_ITEMS,
  MONTHS,
  OPENING_BALANCE,
  OUTFLOW_GROUPS,
  OUTFLOW_ITEMS,
  RANGES,
  RESERVE_FLOOR,
  type Granularity,
  type InflowKey,
  type MonthRow,
  type OutflowKey,
  type Range,
  type RangeKey,
} from "./data"

const MONTH_NAMES = [
  "1月", "2月", "3月", "4月", "5月", "6月",
  "7月", "8月", "9月", "10月", "11月", "12月",
]

/** 一个绘图列：一个月或一个季度。outflow 取负值，柱朝下；balance 是该期合格率。 */
export type Period = {
  key: string
  label: string
  caption: string
  inflow: number
  outflow: number
  net: number
  balance: number
  inflows: Record<InflowKey, number>
  outflows: Record<OutflowKey, number>
}

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0)
const sumOf = (record: Record<string, number>) => sum(Object.values(record))

function monthParts(key: string) {
  const [year, month] = key.split("-").map(Number)
  return { year, month: month - 1 }
}

/** 每月一行；合格率由当月合格/不合格批次直接算出，不累计。 */
const MONTH_PERIODS: Period[] = (() => {
  return MONTHS.map((row: MonthRow) => {
    const { year, month } = monthParts(row.key)
    const inflow = sumOf(row.inflows)
    const outflow = sumOf(row.outflows)
    return {
      key: row.key,
      label: MONTH_NAMES[month],
      caption: `${year}年${MONTH_NAMES[month]}`,
      inflow,
      outflow: -outflow,
      net: inflow - outflow,
      balance: (inflow / (inflow + outflow)) * 100,
      inflows: row.inflows,
      outflows: row.outflows,
    }
  })
})()

export const rangeOf = (key: RangeKey): Range =>
  RANGES.find((range) => range.value === key) ?? RANGES[RANGES.length - 1]

/** 窗口内的月份、对比窗口，以及窗口开始前的基准合格率。 */
function windowOf(key: RangeKey) {
  const range = rangeOf(key)
  const start = MONTH_PERIODS.length - range.months
  const priorStart = start - range.back
  return {
    months: MONTH_PERIODS.slice(start),
    prior: MONTH_PERIODS.slice(priorStart, priorStart + range.months),
    opening: start > 0 ? MONTH_PERIODS[start - 1].balance : OPENING_BALANCE,
  }
}

function addRecords<K extends string>(
  a: Record<K, number>,
  b: Record<K, number>
) {
  const total = { ...a }
  for (const key of Object.keys(b) as K[]) total[key] = a[key] + b[key]
  return total
}

/** 绘图列：窗口内的月份，或按自然季合并后的季度。 */
export function periodsOf(key: RangeKey, granularity: Granularity): Period[] {
  const { months } = windowOf(key)
  if (granularity === "month") return months
  const quarters = new Map<string, Period>()
  for (const month of months) {
    const { year, month: index } = monthParts(month.key)
    const quarter = Math.floor(index / 3) + 1
    const quarterKey = `${year}年第${quarter}季度`
    const current = quarters.get(quarterKey)
    quarters.set(
      quarterKey,
      current
        ? {
            ...current,
            inflow: current.inflow + month.inflow,
            outflow: current.outflow + month.outflow,
            net: current.net + month.net,
            balance: month.balance,
            inflows: addRecords(current.inflows, month.inflows),
            outflows: addRecords(current.outflows, month.outflows),
          }
        : {
            ...month,
            key: quarterKey,
            label: `${quarter}季度`,
            caption: quarterKey,
          }
    )
  }
  return [...quarters.values()]
}

/** 瀑布的一列：相对窗口基准合格率的百分点变化，最后一柱是净变化。 */
export type BridgeStep = {
  key: string
  label: string
  caption: string
  kind: "step" | "close"
  /** 柱体相对基准的起止百分点。 */
  range: [number, number]
  /** 连接线所在的百分点。 */
  level: number
  /** 前后两期的真实合格率，供 tooltip 使用。 */
  from: number
  to: number
}

/** 窗口的合格率瀑布：每期的变化，末柱为期末对期初的净变化。 */
export function bridgeOf(key: RangeKey, granularity: Granularity) {
  const { opening } = windowOf(key)
  const periods = periodsOf(key, granularity)
  const closing = periods[periods.length - 1].balance
  const column = (
    step: Omit<BridgeStep, "range" | "level">,
    start: number
  ): BridgeStep => {
    const end = step.to - opening
    return {
      ...step,
      range: [Math.min(start, end), Math.max(start, end)],
      level: end,
    }
  }
  const steps = periods.map((period, index) => {
    const from = index === 0 ? opening : periods[index - 1].balance
    return column(
      {
        key: period.key,
        label: period.label,
        caption: period.caption,
        kind: "step",
        from,
        to: period.balance,
      },
      from - opening
    )
  })
  const close = column(
    {
      key: "close",
      label: "期末",
      caption: `期末，${periods[periods.length - 1].caption}`,
      kind: "close",
      from: opening,
      to: closing,
    },
    0
  )
  return { opening, steps: [...steps, close] }
}

/** "2025年10月 至 2026年9月"；同年只写月份。 */
export function windowCaption(key: RangeKey) {
  const { months } = windowOf(key)
  const first = monthParts(months[0].key)
  const last = monthParts(months[months.length - 1].key)
  const from =
    first.year === last.year ? MONTH_NAMES[first.month] : `${first.year}年${MONTH_NAMES[first.month]}`
  return `${from} 至 ${last.year}年${MONTH_NAMES[last.month]}`
}

/** KPI 条的数字：合格率、批次净变化、月均不合格、最低合格率。 */
export function statsOf(key: RangeKey) {
  const { months, prior, opening } = windowOf(key)
  const first = monthParts(months[0].key)
  const closing = months[months.length - 1].balance
  const batchesIn = sum(months.map((month) => month.inflow))
  const batchesOut = -sum(months.map((month) => month.outflow))
  const net = batchesIn - batchesOut
  const priorNet = sum(prior.map((month) => month.net))
  const rejectPerMonth = batchesOut / months.length
  const priorReject = -sum(prior.map((month) => month.outflow)) / prior.length
  const lowMonth = months.reduce((lowest, month) =>
    month.balance < lowest.balance ? month : lowest
  )
  const openedOn = `${first.year}年${MONTH_NAMES[first.month]}1日`
  // 基准也参与最低点，避免窗口起点更高时漏掉。
  const low =
    opening < lowMonth.balance
      ? { balance: opening, when: `${first.year}年${MONTH_NAMES[first.month]}` }
      : { balance: lowMonth.balance, when: lowMonth.caption }
  const onTarget = months.filter((month) => month.balance >= RESERVE_FLOOR).length
  return {
    opening,
    openedOn,
    closing,
    closingChange: closing - opening,
    batchesIn,
    batchesOut,
    net,
    priorNet,
    netDelta: net - priorNet,
    burn: rejectPerMonth,
    burnChange: ((rejectPerMonth - priorReject) / priorReject) * 100,
    coverage: (onTarget / months.length) * 100,
    low,
    headroom: low.balance - RESERVE_FLOOR,
  }
}

export type CashflowStats = ReturnType<typeof statsOf>

export type BreakdownLine = {
  key: string
  label: string
  amount: number
  rate?: number | null
  batches?: number
}

/** 窗口内两类的分项汇总，按批次数从大到小。 */
export function breakdownOf(key: RangeKey) {
  const { months } = windowOf(key)
  const lines = (
    rows: { key: string; label: string; of: (month: Period) => number }[]
  ): BreakdownLine[] =>
    rows
      .map((row) => ({
        key: row.key,
        label: row.label,
        amount: sum(months.map(row.of)),
      }))
      .sort((a, b) => b.amount - a.amount)
  return {
    inflows: lines(
      INFLOW_ITEMS.map((item) => ({
        ...item,
        of: (month) => month.inflows[item.key],
      }))
    ),
    outflows: lines(
      OUTFLOW_GROUPS.map((group) => ({
        key: group.key,
        label: group.label,
        of: (month) => sum(group.items.map((item) => month.outflows[item])),
      }))
    ),
  }
}

// ── 格式化 ──

// 真减号比连字符宽，不会读成小数点。
const MINUS = "\u2212"

/** 批次数：1,685 批；负数带真减号。 */
export function formatBatches(value: number) {
  const sign = value < 0 ? MINUS : ""
  return `${sign}${Math.round(Math.abs(value)).toLocaleString("zh-CN")} 批`
}

/** 合格率：98.4%。 */
export const formatRate = (value: number) => `${value.toFixed(1)}%`

/** 百分点变化：+0.5pp、−0.5pp。 */
export const formatPP = (value: number) => {
  const sign = value > 0 ? "+" : value < 0 ? MINUS : ""
  return `${sign}${Math.abs(value).toFixed(1)}pp`
}

/** 相对变化：+8.2%、−8.2%。 */
export const formatPercent = (value: number) => {
  const sign = value > 0 ? "+" : value < 0 ? MINUS : ""
  return `${sign}${Math.abs(value).toFixed(1)}%`
}

/** 轴刻度：1.6k / 98 / −800；同一函数兼顾批次轴与合格率轴。 */
export function formatTick(value: number) {
  const sign = value < 0 ? MINUS : ""
  const abs = Math.abs(value)
  if (abs >= 1000) return `${sign}${Number((abs / 1000).toFixed(1))}k`
  return `${sign}${Math.round(abs)}`
}

/** 与目标线的距离：+0.5pp 高于目标 / −1.2pp 低于目标 / 达到目标。 */
export const reserveGap = (headroom: number) =>
  headroom === 0
    ? "达到目标"
    : `${formatPP(headroom)} ${headroom > 0 ? "高于目标" : "低于目标"}`

/** 瀑布区相对基准的变化：+0.5pp、0、−0.5pp。 */
export const formatChange = (value: number) =>
  value > 0 ? `+${Math.abs(value).toFixed(1)}pp` : value < 0 ? `${MINUS}${Math.abs(value).toFixed(1)}pp` : "0"

// ── 导出 ──

const TABLE_HEAD = [
  "月份",
  ...INFLOW_ITEMS.map((item) => item.label),
  "合格批次合计",
  ...OUTFLOW_ITEMS.map((item) => item.label),
  "不合格批次合计",
  "净变化",
  "合格率",
]

/** 当前窗口的每一期与分项，逗号或制表符分隔。 */
export function tableOf(periods: Period[], separator: "," | "\t") {
  const rows = periods.map((period) =>
    [
      period.caption,
      ...INFLOW_ITEMS.map((item) => period.inflows[item.key]),
      period.inflow,
      ...OUTFLOW_ITEMS.map((item) => period.outflows[item.key]),
      -period.outflow,
      period.net,
      `${period.balance.toFixed(1)}%`,
    ].join(separator)
  )
  return [TABLE_HEAD.join(separator), ...rows].join("\n")
}

/** 供聊天或状态汇报使用的纯文本摘要。 */
export function summaryOf(key: RangeKey) {
  const range = rangeOf(key)
  const stats = statsOf(key)
  return [
    `质量分析，${range.label}（${windowCaption(key)}）：`,
    `合格率 ${formatRate(stats.closing)}，较基准 ${formatPP(stats.closingChange)}；`,
    `合格 ${formatBatches(stats.batchesIn)}，不合格 ${formatBatches(stats.batchesOut)}，`,
    `净变化 ${formatBatches(stats.net)}（${range.prior} ${formatBatches(stats.netDelta)}）。`,
    `月均不合格 ${formatBatches(stats.burn)}，${stats.coverage.toFixed(0)}% 的月份达标；`,
    `最低点 ${formatRate(stats.low.balance)}（${stats.low.when}），${reserveGap(stats.headroom)}。`,
  ].join(" ")
}

// ── 真实数据（老采购中心月度接口）──────────────────────────────────────────
// 下面这些函数与上面的 demo 函数算法一致，只是入参换成老接口返回的月份。
// demo 那一套保留给原组件与其它引用方，避免牵动既有测试；质量正式页只走真实分支。

const EMPTY_IN = (): Record<InflowKey, number> =>
  Object.fromEntries(INFLOW_ITEMS.map((item) => [item.key, 0])) as Record<
    InflowKey,
    number
  >
const EMPTY_OUT = (): Record<OutflowKey, number> =>
  Object.fromEntries(OUTFLOW_ITEMS.map((item) => [item.key, 0])) as Record<
    OutflowKey,
    number
  >
const monthName = (key: string) => `${Number(key.slice(5, 7))}月`

/** 一行月度真实数据 → 一个绘图列；分项口径老接口没有，留 0 不猜。 */
function realPeriod(month: QualityMonth): Period {
  const pass = Math.max(0, num(month.pass))
  const fail = Math.max(0, num(month.fail))
  const rate = month.rate == null ? (pass + fail ? (pass / (pass + fail)) * 100 : 0) : num(month.rate)
  return {
    key: month.key,
    label: monthName(month.key),
    caption: `${month.key.slice(0, 4)}年${monthName(month.key)}`,
    inflow: pass,
    outflow: -fail,
    net: pass - fail,
    balance: rate,
    inflows: EMPTY_IN(),
    outflows: EMPTY_OUT(),
  }
}

const num = (value: unknown) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function realPeriods(months: QualityMonth[]) {
  return [...months]
    .sort((a, b) => String(a.key).localeCompare(String(b.key)))
    .map(realPeriod)
}

/** 真实数据下的窗口：按末月向前取 range.months 个月。 */
function realWindow(months: QualityMonth[], key: RangeKey) {
  const all = realPeriods(months)
  const size = rangeOf(key).months
  return {
    all,
    months: all.slice(-size),
    prior: all.slice(Math.max(0, all.length - size - rangeOf(key).back), all.length - size),
  }
}

export function periodsFrom(
  months: QualityMonth[],
  key: RangeKey,
  granularity: Granularity
): Period[] {
  const { months: window } = realWindow(months, key)
  if (granularity === "month") return window
  const quarters = new Map<string, Period>()
  for (const month of window) {
    const year = month.key.slice(0, 4)
    const index = Number(month.key.slice(5, 7)) - 1
    const quarter = Math.floor(index / 3) + 1
    const quarterKey = `${year}年第${quarter}季度`
    const current = quarters.get(quarterKey)
    quarters.set(
      quarterKey,
      current
        ? {
            ...current,
            inflow: current.inflow + month.inflow,
            outflow: current.outflow + month.outflow,
            net: current.net + month.net,
            balance: month.balance,
            inflows: EMPTY_IN(),
            outflows: EMPTY_OUT(),
          }
        : {
            ...month,
            key: quarterKey,
            label: `${quarter}季度`,
            caption: quarterKey,
          }
    )
  }
  return [...quarters.values()]
}

/** 真实瀑布：期初取数据里窗口前一月的合格率，没有则用窗口首月。 */
export function bridgeFrom(
  months: QualityMonth[],
  key: RangeKey,
  granularity: Granularity,
  openingRate: number | null
) {
  const { all, months: window } = realWindow(months, key)
  const opening =
    openingRate == null
      ? (all[Math.max(0, all.length - rangeOf(key).months - 1)]?.balance ??
        window[0]?.balance ??
        0)
      : num(openingRate)
  const periods = periodsFrom(months, key, granularity)
  if (periods.length === 0) return { opening, steps: [] as BridgeStep[] }
  const closing = periods[periods.length - 1].balance
  const column = (
    step: Omit<BridgeStep, "range" | "level">,
    start: number
  ): BridgeStep => {
    const end = step.to - opening
    return {
      ...step,
      range: [Math.min(start, end), Math.max(start, end)],
      level: end,
    }
  }
  const steps = periods.map((period, index) =>
    column(
      {
        key: period.key,
        label: period.label,
        caption: period.caption,
        kind: "step" as const,
        from: index === 0 ? opening : periods[index - 1].balance,
        to: period.balance,
      },
      (index === 0 ? opening : periods[index - 1].balance) - opening
    )
  )
  steps.push(
    column(
      {
        key: "close",
        label: "期末",
        caption: `期末，${periods[periods.length - 1].caption}`,
        kind: "close",
        from: opening,
        to: closing,
      },
      0
    )
  )
  return { opening, steps }
}

export function statsFrom(
  months: QualityMonth[],
  key: RangeKey,
  openingRate: number | null
) {
  const { all, months: window, prior } = realWindow(months, key)
  const opening =
    openingRate == null
      ? (all[Math.max(0, all.length - rangeOf(key).months - 1)]?.balance ??
        window[0]?.balance ??
        0)
      : num(openingRate)
  const first = window[0]?.key ?? ""
  const batchesIn = sum(window.map((month) => month.inflow))
  const batchesOut = -sum(window.map((month) => month.outflow))
  // 合格率按所选区间累计：合格批 / (合格批 + 不合格批)，未判定不计入分母。
  // 选「年初至今」即全年合格率；选「近 6 个月」即该区间累计合格率。
  // 不再是最后一月单月率——避免把期末单月冒充全年。
  const judgedInWindow = batchesIn + batchesOut
  const closing = judgedInWindow ? (batchesIn / judgedInWindow) * 100 : 0
  const net = batchesIn - batchesOut
  const priorNet = sum(prior.map((month) => month.net))
  const rejectPerMonth = window.length ? batchesOut / window.length : 0
  const priorReject = prior.length
    ? -sum(prior.map((month) => month.outflow)) / prior.length
    : 0
  const lowMonth = window.reduce<Period | null>(
    (lowest, month) =>
      lowest === null || month.balance < lowest.balance ? month : lowest,
    null
  )
  const openedOn = first
    ? `${first.slice(0, 4)}年${monthName(first)}1日`
    : "—"
  const low =
    lowMonth === null
      ? { balance: opening, when: "—" }
      : opening < lowMonth.balance
        ? { balance: opening, when: openedOn }
        : { balance: lowMonth.balance, when: lowMonth.caption }
  const onTarget = window.filter((month) => month.balance >= RESERVE_FLOOR).length
  return {
    opening,
    openedOn,
    closing,
    closingChange: closing - opening,
    batchesIn,
    batchesOut,
    net,
    priorNet,
    netDelta: net - priorNet,
    burn: rejectPerMonth,
    burnChange: priorReject === 0 ? 0 : ((rejectPerMonth - priorReject) / priorReject) * 100,
    coverage: window.length ? (onTarget / window.length) * 100 : 0,
    low,
    headroom: low.balance - RESERVE_FLOOR,
  }
}

export function breakdownFrom(breakdown: QualityBreakdown) {
  return {
    inflows: breakdown.inflows.map((line) => ({
      key: line.key,
      label: line.label,
      amount: line.amount,
      rate: line.rate,
      batches: line.batches,
    })),
    outflows: breakdown.outflows.map((line) => ({
      key: line.key,
      label: line.label,
      amount: line.amount,
    })),
  }
}

export function windowCaptionFrom(months: QualityMonth[], key: RangeKey) {
  const { months: window } = realWindow(months, key)
  if (window.length === 0) return "—"
  const first = window[0].key
  const last = window[window.length - 1].key
  return first.slice(0, 4) === last.slice(0, 4)
    ? `${monthName(first)} 至 ${last.slice(0, 4)}年${monthName(last)}`
    : `${first.slice(0, 4)}年${monthName(first)} 至 ${last.slice(0, 4)}年${monthName(last)}`
}

/** 真实数据的导出表：只导接口有的字段，分项留空不写假数。 */
export function tableFrom(periods: Period[], separator: "," | "\t") {
  const head = ["月份", "合格批次", "不合格批次", "净变化", "合格率"]
  const rows = periods.map((period) =>
    [
      period.caption,
      period.inflow,
      -period.outflow,
      period.net,
      `${period.balance.toFixed(1)}%`,
    ].join(separator)
  )
  return [head.join(separator), ...rows].join("\n")
}

export function summaryFrom(
  stats: CashflowStats,
  range: Range,
  caption: string
) {
  return [
    `质量分析，${range.label}（${caption}）：`,
    `合格率 ${formatRate(stats.closing)}，较基准 ${formatPP(stats.closingChange)}；`,
    `合格 ${formatBatches(stats.batchesIn)}，不合格 ${formatBatches(stats.batchesOut)}，`,
    `净变化 ${formatBatches(stats.net)}（${range.prior} ${formatBatches(stats.netDelta)}）。`,
    `月均不合格 ${formatBatches(stats.burn)}，${stats.coverage.toFixed(0)}% 的月份达标；`,
    `最低点 ${formatRate(stats.low.balance)}（${stats.low.when}），${reserveGap(stats.headroom)}。`,
  ].join(" ")
}
