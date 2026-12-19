"use client"

/**
 * Operating Margin: FY2026 revenue and operating expenses as paired columns,
 * the operating margin they leave in a lane above, the plan's target and a
 * hatched forecast, while the open month's ledger entries post live.
 * Customize: data.ts for the year and the plan, ledger-feed.ts for entries.
 */
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"
import { toast } from "sonner"

import { MarginEmpty, MarginError, MarginSkeleton } from "./chart-states"
import { ChartToolbar, SHORTCUTS, type ChartActions } from "./chart-toolbar"
import {
  CHART_CONFIG,
  coverageOf,
  DEFAULT_REAL_VIEW,
  DEFAULT_VIEW,
  FISCAL_YEAR,
  monthName,
  MONTHS,
  periodsOf,
  priorOf,
  TARGET_MARGIN,
  totalsOf,
  yearOf,
  type AnyGranularity,
  type Granularity,
  type Ledger,
  type Period,
  type ViewState,
} from "./data"
import { useDemoState, useFrozenDemo } from "./demo-state"
import { EntryTicker, type TickerItem } from "./entry-ticker"
import {
  formatPercent,
  formatPoints,
  formatStamp,
  formatTons,
  monthSpan,
  periodTitle,
} from "./format"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON, UI_ICONS } from "./icons"
import { KpiStrip, type Kpi } from "./kpi-strip"
import {
  GAP_SEED,
  gapBefore,
  LAST_EVENT,
  OPENING_ENTRIES,
  seeded,
  SNAPSHOTS,
  SYNC_MS,
  SYNC_STEP,
  type FeedEvent,
} from "./ledger-feed"
import type {
  HomeStockTrendPayload,
  StockDailyPoint,
} from "@/lib/home-stock-trend"
import { MarginPlot, type PlotHandle, type Pulse } from "./margin-plot"
import { delayStyle, REVEAL, REVEAL_STYLE } from "./plot-motion"
import { isEntrance, RevealContext, useReveal } from "./use-reveal"
import {
  CAP_BOX,
  DotSeparator,
  Fact,
  LineKey,
  LiveDot,
  SeriesDot,
  TargetKey,
} from "./value-faces"

const DEMO_STATES = ["loading", "empty", "error"] as const
/** The feed's word in a designed state, where nothing posts. */
const FEED_WORD = {
  loading: "连接中",
  empty: "暂无数据",
  error: "已离线",
} as const satisfies Record<(typeof DEMO_STATES)[number], string>
const UNIT_NAME = { month: "月", quarter: "季" } as const
/** How many postings the entry strip keeps. */
const RECENT = 4
const FIRST_GAP_MS = 500

/** Where the ledger stands: actuals to date, the same span a year earlier,
 *  the full-year outlook and the open month to date.
 *  ⛔ 覆盖率必须显式传入：`totalsOf` 不再由吨位反推 margin，漏传会静默变 0%。 */
function standingOf(ledger: Ledger) {
  const year = yearOf(ledger)
  const open = year[ledger.open]
  return {
    // ⛔ 库存是**时点值**，只取开月这一个月。全年累加会得出 21 万吨这种
    //    「把 12 个月库存加在一起」的假数字 —— 原 block 是流量口径才敢求和。
    ytd: totalsOf([open.total], coverageOf(ledger.open, 1)),
    prior: priorOf(ledger),
    outlook: totalsOf(
      year.map((month) => month.total),
      coverageOf(0, MONTHS.length)
    ),
    open: totalsOf([ledger.posted], coverageOf(ledger.open, 1)),
  }
}

/** A margin's gap to the target, in words beside its direction. */
function targetMeta(margin: number): Kpi["meta"] {
  const gap = margin - TARGET_MARGIN
  return {
    direction: gap >= 0 ? "up" : "down",
    good: gap >= 0,
    text: `${formatPercent(Math.abs(gap))} ${gap >= 0 ? "高于" : "低于"}目标`,
  }
}

function kpisOf(ledger: Ledger): Kpi[] {
  const { ytd, prior, outlook, open } = standingOf(ledger)
  const growth = (now: number, then: number, tone: boolean): Kpi["meta"] => {
    const change = then ? now / then - 1 : 0
    return {
      direction: change >= 0 ? "up" : "down",
      good: tone ? change >= 0 : null,
      text: `${formatPercent(change, true)} 较去年同期`,
    }
  }
  // 覆盖率对目标的差距领跑：这才是本图要回答的问题。
  return [
    {
      id: "outlook",
      label: "全年覆盖率",
      value: formatPercent(outlook.margin),
      raw: outlook.margin,
      good: "up",
      meta: targetMeta(outlook.margin),
    },
    {
      id: "open",
      label: `${monthName(ledger.open)}覆盖率`,
      value: formatPercent(open.margin),
      raw: open.margin,
      good: "up",
      meta: targetMeta(open.margin),
    },
    {
      id: "revenue",
      label: "原材料库存",
      value: formatTons(ytd.revenue),
      raw: ytd.revenue,
      good: "up",
      meta: growth(ytd.revenue, prior.revenue, true),
    },
    {
      id: "expenses",
      label: "产品库存",
      value: formatTons(ytd.expenses),
      raw: ytd.expenses,
      good: "up",
      meta: growth(ytd.expenses, prior.expenses, true),
    },
  ]
}

function summaryOf(ledger: Ledger, at: number) {
  const { ytd, outlook, open } = standingOf(ledger)
  return `${FISCAL_YEAR}年截至${formatStamp(at)}：原材料${formatTons(ytd.revenue)}，产品${formatTons(ytd.expenses)}，合计${formatTons(ytd.revenue + ytd.expenses)}；安全库存覆盖率${formatPercent(ytd.margin)}。${monthName(ledger.open)}当月${formatPercent(open.margin)}，全年${formatPercent(outlook.margin)}，目标${formatPercent(TARGET_MARGIN)}。`
}

/** The plotted periods as a table: the full period as plotted, then its
 *  actuals to date; each set adds up on its own. */
function tableOf(rows: Period[], separator: string) {
  const header = [
    "期间",
    "状态",
    "原材料库存_吨",
    "产品库存_吨",
    "合计_吨",
    "安全库存覆盖率",
    "已采_原材料_吨",
    "已采_产品_吨",
    "已采_合计_吨",
    "已采_覆盖率",
  ]
  const tons = (value: number) => Math.round(value)
  const lines = rows.map((row) => {
    const posted = totalsOf([row.posted], row.margin)
    return [
      periodTitle(row),
      row.status,
      tons(row.revenue),
      tons(row.expenses),
      tons(row.revenue + row.expenses),
      row.projectedMargin.toFixed(4),
      tons(posted.revenue),
      tons(posted.expenses),
      tons(posted.revenue + posted.expenses),
      posted.revenue || posted.expenses ? posted.margin.toFixed(4) : "",
    ].join(separator)
  })
  return [header.join(separator), ...lines].join("\n")
}

/** The latest postings, newest first, as of entry `seq`; before the feed
 *  has posted, the ones that landed just before it opened. */
function recentOf(seq: number): TickerItem[] {
  const items: TickerItem[] = []
  for (let at = seq; at > 0 && items.length < RECENT; at -= 1) {
    const event = SNAPSHOTS[at].event
    if (event) items.push({ seq: at, event })
  }
  OPENING_ENTRIES.slice(0, RECENT - items.length).forEach((event, i) =>
    items.push({ seq: -1 - i, event })
  )
  return items
}

/* ── 真数据路径 ──────────────────────────────────────────────────────────
 * 只准备数据，视觉子组件（KpiStrip / MarginPlot / EntryTicker）原样接收。
 * demo 路径上面的 ledger 派生函数一行不改，未传 data 时行为逐字一致。
 */

const sortedPoints = (data: HomeStockTrendPayload) =>
  [...data.points].sort((a, b) => a.ym.localeCompare(b.ym))

/** `2026-08` → 7（0 起的月份索引）；坏值落到 0，不让 NaN 传播到图表。 */
function monthIndexOf(ym: string) {
  const month = Number(ym.slice(5, 7)) - 1
  return Number.isInteger(month) && month >= 0 && month < 12 ? month : 0
}

const DAY_MS = 86_400_000
/** `2026-11-25` → `11/25`，横轴沿用原 block 的短标签风格。 */
const shortDate = (date: string) => date.slice(5).replace("-", "/")
const windowName = (granularity: AnyGranularity) =>
  granularity === "7d" ? "近7天" : "近30天"

/** 以最后一天为基准的最近 N 个日历日（7/30）。⛔ 缺的日期本来就不在
 *  daily 里：不插值、不补零、不凑满 7/30 根柱。 */
export function realWindowOf(
  data: HomeStockTrendPayload,
  granularity: AnyGranularity
): StockDailyPoint[] {
  const daily = [...data.daily].sort((a, b) => a.date.localeCompare(b.date))
  if (daily.length === 0) return []
  const days = granularity === "7d" ? 7 : 30
  const last = daily[daily.length - 1]
  const lastTime = Date.parse(`${last.date}T00:00:00Z`)
  if (!Number.isFinite(lastTime)) return daily.slice(-days)
  const from = lastTime - (days - 1) * DAY_MS
  return daily.filter((point) => {
    const time = Date.parse(`${point.date}T00:00:00Z`)
    return Number.isFinite(time) && time >= from && time <= lastTime
  })
}

/** 覆盖率真历史：按 scope 取不晚于 date 的最后一次真实测量值（前向沿用，
 *  ⛔ 不插值、不产生新数字）。scope 由数据决定：category 有历史就用它，
 *  物料级(item)攒够后再切；两种口径绝不混算成一条线。 */
function coverageLookup(data: HomeStockTrendPayload) {
  const history = [...(data.coverageHistory ?? [])].sort((a, b) =>
    a.date.localeCompare(b.date)
  )
  const category = history.filter((p) => p.scope === "category")
  const item = history.filter((p) => p.scope === "item")
  // item 至少 7 点才够画一条线，否则用老项目迁移来的 category 真历史。
  const series = item.length >= 7 ? item : category
  const scope = item.length >= 7 ? "item" : "category"
  const last = series[series.length - 1]
  const pick = (date: string) => {
    let hit: (typeof series)[number] | undefined
    for (const point of series) {
      if (point.date <= date) hit = point
      else break
    }
    return (hit ?? series[0])?.coverage ?? data.coverageNow ?? 0
  }
  return {
    pick,
    scope,
    lastDate: last?.date ?? "",
    lastValue: last?.coverage ?? null,
    count: series.length,
  }
}

/** 真快照按窗口逐日构造成绘制用的 Period[]，不走 demo 的 ledger 状态机。
 *  覆盖率取 coverageHistory 真实测量值（前向沿用最后已知值，不插值）。
 *  空快照给一根零柱，避免空数组令轴算出 Infinity。 */
export function realPeriodsOf(
  data: HomeStockTrendPayload,
  granularity: AnyGranularity
): Period[] {
  const coverage = coverageLookup(data)
  const all = [...data.daily].sort((a, b) => a.date.localeCompare(b.date))
  const lastDate = all[all.length - 1]?.date
  const window = realWindowOf(data, granularity)
  if (window.length === 0) {
    const date = data.bookedThrough || `${FISCAL_YEAR}-12-01`
    return [
      {
        key: shortDate(date),
        title: date,
        start: 0,
        months: 1,
        status: "closed",
        revenue: 0,
        expenses: 0,
        posted: { revenue: 0, expenses: 0 },
        net: 0,
        margin: coverage.pick(date),
        projectedMargin: coverage.pick(date),
      },
    ]
  }
  // 柱身份用全量序号：切 30天/7天时留下来的同一天仍认得自己。
  const ordinal = new Map(all.map((point, index) => [point.date, index]))
  return window.map((point, index) => ({
    key: shortDate(point.date),
    title: point.date,
    start: ordinal.get(point.date) ?? index,
    months: 1,
    status: point.date === lastDate ? "open" : "closed",
    revenue: point.raw,
    expenses: point.product,
    posted: { revenue: point.raw, expenses: point.product },
    net: point.raw - point.product,
    margin: coverage.pick(point.date),
    projectedMargin: coverage.pick(point.date),
  }))
}

/** KPI 卡的 5 个槽位沿用 demo，数值换成真快照；覆盖率如实标为当前值。 */
function realKpisOf(data: HomeStockTrendPayload): Kpi[] {
  const points = sortedPoints(data)
  const latest = points[points.length - 1]
  const previous = points[points.length - 2]
  const coverage = data.coverageNow ?? 0
  // 第二张卡跟随折线的真实口径与末值：不再把「当前物料值」贴成某月覆盖率。
  const cov = coverageLookup(data)
  const trendCoverage = cov.lastValue ?? 0
  const trendScopeName = cov.scope === "item" ? "物料" : "品类"
  const trendMeta = (): Kpi["meta"] => ({
    direction: trendCoverage >= TARGET_MARGIN ? "up" : "down",
    good: trendCoverage >= TARGET_MARGIN,
    text: cov.lastDate
      ? `${trendScopeName}级 · 截至 ${shortDate(cov.lastDate)}`
      : `无${trendScopeName}级历史`,
  })
  const raw = latest?.raw ?? 0
  const product = latest?.product ?? 0
  const versusLastMonth = (now: number, then: number): Kpi["meta"] => {
    const change = then ? now / then - 1 : 0
    return {
      direction: change >= 0 ? "up" : "down",
      good: null,
      text: `${formatPercent(change, true)} 较上月`,
    }
  }
  const coverageMeta = (): Kpi["meta"] => ({
    direction: coverage >= TARGET_MARGIN ? "up" : "down",
    good: coverage >= TARGET_MARGIN,
    text:
      data.coverageNow === null
        ? "无物料级数据"
        : `当前值 · ${data.coverageScope} 种物料`,
  })
  return [
    {
      id: "outlook",
      label: "当前物料覆盖率",
      value: formatPercent(coverage),
      raw: coverage,
      good: "up",
      meta: coverageMeta(),
    },
    {
      id: "open",
      // ⛔ 原版把「当前物料值」贴上月份标签编造某月覆盖率；真数据下改为
      //    折线同口径的真实末值，标签直接写清 scope，不与当前物料值混淆。
      label: `${trendScopeName}达标率`,
      value: formatPercent(trendCoverage),
      raw: trendCoverage,
      good: "up",
      meta: trendMeta(),
    },
    {
      id: "revenue",
      label: "原材料库存",
      value: formatTons(raw),
      raw: raw,
      good: "up",
      meta: versusLastMonth(raw, previous?.raw ?? 0),
    },
    {
      id: "expenses",
      label: "产品库存",
      value: formatTons(product),
      raw: product,
      good: "up",
      meta: versusLastMonth(product, previous?.product ?? 0),
    },
  ]
}

/** 真数据没有逐笔入账流水；流水条改显真实快照日期，组件与样式原样。 */
function realRecentOf(data: HomeStockTrendPayload): TickerItem[] {
  const daily = [...data.daily].sort((a, b) => b.date.localeCompare(a.date))
  // 老 payload 可能没有 daily，仍按月度快照兜底。
  const latest = daily.length ? daily : sortedPoints(data).reverse()
  return latest.slice(0, RECENT).map((point, index) => {
    const date = "date" in point ? point.date : point.snapDate
    return {
      seq: -1 - index,
      event: {
        type: "close",
        month: monthIndexOf(date),
        label: shortDate(date),
      } satisfies FeedEvent,
    }
  })
}

function realSummaryOf(
  data: HomeStockTrendPayload,
  at: number,
  granularity: AnyGranularity
) {
  const latest = sortedPoints(data).at(-1)
  const raw = latest?.raw ?? 0
  const product = latest?.product ?? 0
  const window = realWindowOf(data, granularity)
  const cov = coverageLookup(data)
  return `${FISCAL_YEAR}年${windowName(granularity)}，${window.length} 个真实快照日；截至${formatStamp(at)}：原材料${formatTons(raw)}，产品${formatTons(product)}，合计${formatTons(raw + product)}；品类达标率${formatPercent(cov.pick(data.bookedThrough))}（${cov.scope === "item" ? "物料级" : "品类级"}真历史，截至 ${shortDate(cov.lastDate)}，口径与首页物料级不同）。`
}

function LegendItem({
  glyph,
  children,
}: {
  glyph: ReactNode
  children: string
}) {
  return (
    <li className="flex h-4 items-center gap-1.5 text-muted-foreground">
      {glyph}
      <span className={CAP_BOX}>{children}</span>
    </li>
  )
}

async function copyText(text: string, title: string, description: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(title, { icon: TOAST_SUCCESS_ICON, description })
  } catch {
    toast.error("复制失败", {
      icon: TOAST_ERROR_ICON,
      description: "浏览器拒绝了剪贴板访问。",
    })
  }
}

/** Whether a key press belongs to a field or an open menu's typeahead. */
const ownsKeys = (target: EventTarget) =>
  target instanceof Element &&
  target.closest(
    "input, textarea, select, [contenteditable='true'], [role='menu']"
  ) !== null

export type ChartProps = {
  /** 追加在工具栏左侧的操作（例如返回采购趋势的切换按钮）。 */
  headerActions?: ReactNode
  /** 覆盖标题；默认「库存趋势」。 */
  title?: string
  /** 覆盖副标题；默认按 FISCAL_YEAR 拼。 */
  description?: string
  /** 真库存趋势；不传或为 null 时保留原版 demo 逐笔入账动画。 */
  data?: HomeStockTrendPayload | null
}

export function Chart({
  headerActions,
  title,
  description: descriptionProp,
  data,
}: ChartProps = {}) {
  // 真数据首帧 30 天；未传 data 的 demo 仍从「按月」起步，逐字不变。
  const [view, setView] = useState<ViewState>(() =>
    data ? DEFAULT_REAL_VIEW : DEFAULT_VIEW
  )
  const [feed, setFeed] = useState(0)
  // ⛔ 默认不播：本块原版模拟「账本逐笔入账」，会让柱子与 KPI 每 1–4 秒
  // 自己变一次。库存是时点数据，页面打开后必须稳定，想看滚动演示再点「实时」。
  const [live, setLive] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const demo = useDemoState(DEMO_STATES)
  const [recovered, setRecovered] = useState(false)
  const state = data ? null : recovered ? null : demo
  const frozen = useFrozenDemo()
  const reveal = useReveal(frozen)
  const { settled } = reveal
  const root = useRef<HTMLDivElement>(null)
  const plot = useRef<PlotHandle>(null)
  const { granularity, forecast } = view

  const { ledger, at: feedAt, event } = SNAPSHOTS[feed]
  // 真数据取 payload 的入账截止日；空/坏值回落到 demo 的 AS_OF，绝不显示 Invalid Date。
  const at = data
    ? Date.parse(`${data.bookedThrough}T00:00:00Z`) || feedAt
    : feedAt
  const rows = useMemo(
    () =>
      data
        ? realPeriodsOf(data, granularity)
        : periodsOf(granularity as Granularity, forecast, ledger),
    [granularity, forecast, ledger, data]
  )
  const realWindow = useMemo(
    () => (data ? realWindowOf(data, granularity) : []),
    [data, granularity]
  )
  // JSX 的副标题字面量一行不动：真数据在这里先备好要显示的文案。
  const covMeta = data ? coverageLookup(data) : null
  const coverageCaption =
    data && covMeta && covMeta.count > 0
      ? `折线为品类达标率真历史（截至 ${shortDate(covMeta.lastDate)}）`
      : "覆盖率为当前物料级参考值"
  const description =
    descriptionProp ??
    (data
      ? `${FISCAL_YEAR}年${windowName(granularity)}，${realWindow.length} 个真实快照日：原材料与产品库存（吨），${coverageCaption}`
      : undefined)
  const pulse = useMemo<Pulse | null>(
    () =>
      data
        ? null
        : event?.type === "entry"
          ? { seq: feed, kind: event.line }
          : null,
    [event, feed, data]
  )
  const kpis = useMemo(() => (data ? realKpisOf(data) : kpisOf(ledger)), [
    ledger,
    data,
  ])
  const recent = useMemo(() => (data ? realRecentOf(data) : recentOf(feed)), [
    feed,
    data,
  ])
  const summary = data
    ? realSummaryOf(data, at, granularity)
    : summaryOf(ledger, at)
  const hasData = state === null
  const openName = data
    ? monthName(monthIndexOf(sortedPoints(data).at(-1)?.ym ?? "2026-12"))
    : monthName(ledger.open)
  // The sync's timer reads the feed as it stands when the sync lands.
  const feedNow = useRef(feed)
  useEffect(() => {
    feedNow.current = feed
  }, [feed])

  // Every entrance on screen at mount joins the one reveal clock; the plot's
  // join as Recharts mounts them.
  useLayoutEffect(() => {
    // Frozen demo guard: ?demo=frozen draws settled, so no reveal starts.
    if (document.documentElement.dataset.demo === "frozen") return
    const animations = root.current?.getAnimations({ subtree: true }) ?? []
    for (const animation of animations.filter(isEntrance))
      reveal.join(animation)
    reveal.start()
    // The reveal runs once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Entries post one at a time once the reveal has landed, each after a gap
  // drawn fresh from a seeded run; Pause clears the pending one at once.
  const gaps = useRef<(() => number) | null>(null)
  useEffect(() => {
    // Frozen demo guard: ?demo=frozen pins the demo, so no timer starts.
    if (document.documentElement.dataset.demo === "frozen") return
    if (!live || !hasData || !settled || feed >= LAST_EVENT) return
    gaps.current ??= seeded(GAP_SEED)
    // The first entry follows the reveal closely; then the ledger's rhythm.
    const gap =
      feed === 0 ? FIRST_GAP_MS : gapBefore(SNAPSHOTS[feed + 1], gaps.current)
    const timer = window.setTimeout(
      () => setFeed((current) => Math.min(current + 1, LAST_EVENT)),
      gap
    )
    return () => window.clearTimeout(timer)
  }, [live, hasData, settled, feed])

  // A sync lands after a short pending beat with the next few entries.
  useEffect(() => {
    // Frozen demo guard: ?demo=frozen lands the sync in its handler.
    if (document.documentElement.dataset.demo === "frozen") return
    if (!syncing) return
    const timer = window.setTimeout(() => {
      const next = Math.min(feedNow.current + SYNC_STEP, LAST_EVENT)
      const landed = next - feedNow.current
      setSyncing(false)
      setFeed(next)
      toast.success("库存已同步", {
        icon: TOAST_SUCCESS_ICON,
        description: landed
          ? `新增 ${landed} 条库存变动。`
          : "已是最新，没有新增变动。",
      })
    }, SYNC_MS)
    return () => window.clearTimeout(timer)
  }, [syncing])

  const patchView = (patch: Partial<ViewState>) => {
    // A toggle mid-reveal lands the reveal first, then morphs from there.
    reveal.settle()
    const next = { ...view, ...patch }
    // The plot measures its bars before the rows change, then morphs.
    if (next.granularity !== granularity || next.forecast !== forecast)
      plot.current?.regroup(
        data
          ? realPeriodsOf(data, next.granularity)
          : periodsOf(next.granularity as Granularity, next.forecast, ledger)
      )
    setView(next)
  }

  const actions: ChartActions = {
    toggleLive: () => {
      reveal.settle()
      // 真库存是时点快照，没有逐笔入账动画可播。
      if (data) return
      setLive(!live)
    },
    sync: () => {
      if (syncing) return
      reveal.settle()
      // 真数据只由服务端 SSR 预取，不在这里伪造一条同步流水。
      if (data) return
      if (document.documentElement.dataset.demo !== "frozen") {
        setSyncing(true)
        return
      }
      setFeed((current) => Math.min(current + SYNC_STEP, LAST_EVENT))
    },
    downloadCsv: () => {
      const url = URL.createObjectURL(
        new Blob([tableOf(rows, ",")], { type: "text/csv" })
      )
      const link = document.createElement("a")
      link.href = url
      link.download = `库存趋势-${FISCAL_YEAR}-${granularity}.csv`
      link.click()
      URL.revokeObjectURL(url)
      toast.success("CSV 已下载", {
        icon: TOAST_SUCCESS_ICON,
        description: data
          ? `${windowName(granularity)}，${rows.length} 个真实快照日。`
          : `${FISCAL_YEAR} 年 ${rows.length} 个${UNIT_NAME[granularity as Granularity]}。`,
      })
    },
    copyData: () =>
      void copyText(
        tableOf(rows, "\t"),
        "已复制数据",
        data
          ? `${rows.length} 个真实快照日 as a table, ready to paste.`
          : `${rows.length} ${UNIT_NAME[granularity as Granularity]} as a table, ready to paste.`
      ),
    copySummary: () =>
      void copyText(summary, "已复制摘要", "可直接粘贴。"),
  }

  const onKeyDown = (keyEvent: KeyboardEvent<HTMLDivElement>) => {
    if (keyEvent.defaultPrevented || keyEvent.altKey || keyEvent.ctrlKey) return
    if (keyEvent.metaKey || keyEvent.nativeEvent.isComposing) return
    if (ownsKeys(keyEvent.target)) return
    const key = keyEvent.key.toUpperCase()
    if (key === SHORTCUTS.forecast) patchView({ forecast: !forecast })
    else if (key === SHORTCUTS.target) patchView({ target: !view.target })
    else if (key === SHORTCUTS.live && hasData) actions.toggleLive()
    else if (key === SHORTCUTS.sync && hasData) actions.sync()
    else return
    keyEvent.preventDefault()
  }

  const forecastSpan = data
    ? null
    : ledger.open < MONTHS.length - 1
      ? monthSpan(ledger.open + 1, MONTHS.length - 1)
      : null
  const chartLabel = data
    ? `${windowName(granularity)}对比原材料与产品库存（${realWindow.length} 个真实快照日），折线为品类达标率真历史（截至 ${shortDate(covMeta?.lastDate ?? "")}），口径与物料级不同；截至${openName}快照。用工具栏切换统计粒度。`
    : `按${granularity === "month" ? "月" : "季"}对比原材料与产品库存，安全库存覆盖率以折线呈现；${openName}进行中${
        forecast && forecastSpan ? `，${forecastSpan}为预测（斜线纹理）` : ""
      }。方向键切换${UNIT_NAME[granularity as Granularity]}。`

  return (
    <RevealContext.Provider value={reveal.join}>
      <Frame
        ref={root}
        spacing="default"
        stacked
        data-chart-36-settled={settled ? "" : undefined}
        className="w-full min-w-0"
        onKeyDown={onKeyDown}
      >
        <style>{REVEAL_STYLE}</style>
        {/* The toolbar is the header's action group, so the two share a
            row and wrap below the title before the subtitle truncates. */}
        <FrameHeader className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div
            data-chart-36-enter=""
            style={delayStyle(REVEAL.title)}
            // 手机端不再为标题预留 224px（basis-56）：标题随剩余宽度收缩并省略，
            // 工具组留在第一行右侧；桌面 ≥sm 仍保持原来的 basis-56。
            className="flex min-w-0 flex-1 basis-0 items-center gap-3 sm:basis-56"
          >
            <IconTile variant="frame" size="sm" aria-hidden="true">
              {UI_ICONS.ledger}
            </IconTile>
            <div className="flex min-w-0 flex-col gap-px">
              <FrameTitle role="heading" aria-level={3} className="truncate">
                {title ?? "库存趋势"}
              </FrameTitle>
              <FrameDescription className="truncate">
                {description ??
                  (data
                    ? `${FISCAL_YEAR}年 原材料与产品库存（吨），覆盖率为当前物料级参考值`
                    : `${FISCAL_YEAR}年 原材料与产品库存（吨），安全库存覆盖率对比目标`)}
              </FrameDescription>
            </div>
          </div>
          {headerActions ? (
            <div className="flex shrink-0 items-center gap-2">
              {headerActions}
            </div>
          ) : null}
          <ChartToolbar
            view={view}
            onViewChange={patchView}
            live={live}
            pulse={live && settled && !frozen}
            syncing={syncing}
            hasData={hasData}
            actions={actions}
            showLive={!data}
          />
        </FrameHeader>

        {state === "loading" ? (
          <MarginSkeleton />
        ) : state === "empty" ? (
          <MarginEmpty
            onSync={() => {
              setRecovered(true)
              actions.sync()
            }}
          />
        ) : state === "error" ? (
          <MarginError onRetry={() => setRecovered(true)} />
        ) : (
          <>
            <FramePanel className="@container">
              <KpiStrip kpis={kpis} />
            </FramePanel>
            <FramePanel className="flex flex-col gap-4">
              <ul
                aria-label="图例"
                className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs"
              >
                <LegendItem glyph={<SeriesDot series="revenue" />}>
                  {CHART_CONFIG.revenue.label}
                </LegendItem>
                <LegendItem glyph={<SeriesDot series="expenses" />}>
                  {CHART_CONFIG.expenses.label}
                </LegendItem>
                <LegendItem glyph={<LineKey />}>
                  {covMeta
                    ? `${covMeta.scope === "item" ? "物料" : "品类"}达标率`
                    : CHART_CONFIG.margin.label}
                </LegendItem>
                {view.target ? (
                  <LegendItem glyph={<TargetKey />}>目标</LegendItem>
                ) : null}
              </ul>
              <MarginPlot
                ref={plot}
                rows={rows}
                target={view.target}
                live={live}
                pulse={pulse}
                settled={settled}
                label={chartLabel}
              />
            </FramePanel>
            <FramePanel>
              <div
                data-chart-36-enter=""
                style={delayStyle(REVEAL.strip)}
                className="flex h-5 min-w-0 items-center gap-3 text-xs"
              >
                <span className={cn(CAP_BOX, "shrink-0 font-medium")}>
                  最新
                </span>
                <EntryTicker items={recent} />
              </div>
            </FramePanel>
          </>
        )}

        <FrameFooter className="flex-row flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex h-4 items-center gap-2">
            <LiveDot
              live={live && hasData}
              pulse={live && hasData && settled && !frozen}
            />
            <span className={cn(CAP_BOX, live && hasData && "text-foreground")}>
              {data
                ? "时点快照"
                : state
                  ? FEED_WORD[state]
                  : live
                    ? "实时"
                    : "已暂停"}
            </span>
          </span>
          <span className="flex min-w-0 items-center gap-1.5">
            <Fact>{`${openName}进行中`}</Fact>
            <DotSeparator />
            <Fact>吨</Fact>
            <DotSeparator />
            <Fact className="tabular-nums">{`截至 ${formatStamp(at)}`}</Fact>
          </span>
        </FrameFooter>
      </Frame>
    </RevealContext.Provider>
  )
}
