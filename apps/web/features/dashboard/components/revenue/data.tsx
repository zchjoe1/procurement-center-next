import { type ComponentType, type SVGProps } from "react"
import {
  HandshakeIcon,
  PackageIcon,
  RocketIcon,
  SproutIcon,
  ZapIcon,
} from "lucide-react"

/**
 * The revenue chart's demo figures, in the shape ReUI chart-9 reads: one
 * column per month for each plan. The plans are the invoice catalog's
 * (../data.tsx), each month's total is the KPI row's (../kpi/data.ts), and
 * the open month by plan is the invoice queue's month, as the margin
 * summary's lines are (../summary/data.ts).
 */

export type PlanId =
  | "growth"
  | "starter"
  | "onboarding"
  | "advisory"
  | "scale"
  // 真数据路径的品类 id 由服务端生成，这里是它的字符串兜底。
  | (string & {})

export type PlanFilter = PlanId | "all"

export interface RevenuePlan {
  id: PlanId
  name: string
  Logo: ComponentType<SVGProps<SVGSVGElement>>
  /** Identity hue, shared by its swatch, its mix segment and its prisms. */
  color: string
}

/** Largest first in the open month: the slices stack in this order, bottom up. */
export const REVENUE_PLANS: RevenuePlan[] = [
  {
    id: "growth",
    name: "Growth Plan",
    Logo: SproutIcon,
    color: "var(--color-teal-500)",
  },
  {
    id: "starter",
    name: "Starter Plan",
    Logo: ZapIcon,
    color: "var(--color-amber-400)",
  },
  {
    id: "onboarding",
    name: "Onboarding Pack",
    Logo: PackageIcon,
    color: "var(--color-violet-500)",
  },
  {
    id: "advisory",
    name: "Advisory Retainer",
    Logo: HandshakeIcon,
    color: "var(--color-sky-500)",
  },
  {
    id: "scale",
    name: "Scale Plan",
    Logo: RocketIcon,
    color: "var(--color-rose-400)",
  },
]

/** Total view: one theme-aware hue for every plan combined. */
export const TOTAL_COLOR = "var(--primary)"

/** The months charted, oldest first, each as the ISO year and month. */
export const CHART_MONTHS = [
  "2026-06",
  "2026-07",
  "2026-08",
  "2026-09",
  "2026-10",
  "2026-11",
] as const

export type ChartMonth =
  | (typeof CHART_MONTHS)[number]
  // 真数据月份来自数据库（如 2026-01），不是 demo 那六个月的字面量。
  | (string & {})

/** The month still open: its column holds revenue booked so far. */
export const OPEN_MONTH: ChartMonth = "2026-11"

/** The dashboard's day; the open month is booked through it. */
export const BOOKED_THROUGH = "2026-11-04"

/** The last closed month, the one the chart opens on. */
export const DEFAULT_MONTH: ChartMonth = "2026-10"

/** Demo sync stamp shown in the footer until a refresh lands. */
export const SYNCED_AT = "2 小时前"

export type RangeKey = "3m" | "6m"

// Short labels: with "Last" in front the toolbar no longer fits beside the
// title in a 665px frame, the chart's width in a 1280px window.
export const RANGES: { value: RangeKey; label: string; months: number }[] = [
  { value: "3m", label: "3 Months", months: 3 },
  { value: "6m", label: "6 Months", months: CHART_MONTHS.length },
]

export type ChartMode = "plans" | "total"

export interface ViewState {
  range: RangeKey
  mode: ChartMode
  values: boolean
  forecast: boolean
  gridlines: boolean
}

export const DEFAULT_VIEW: ViewState = {
  range: "6m",
  mode: "plans",
  values: true,
  forecast: true,
  gridlines: true,
}

/** Net revenue, USD, one column per entry in `CHART_MONTHS`. The open
 *  month's column is the invoice queue's month, added up by plan. */
// prettier-ignore
export const REVENUE: Record<PlanId, readonly number[]> = {
  growth:     [56_500, 54_380, 54_810, 51_960, 47_590, 53_790],
  starter:    [30_180, 28_640, 28_600, 26_730, 24_250, 27_260],
  onboarding: [19_570, 18_880, 19_200, 18_240, 16_740, 19_040],
  advisory:   [21_500, 20_330, 19_990, 18_610, 16_740, 18_760],
  scale:      [10_050,  9_770,  9_800,  9_360,  8_530,  9_570],
}

/**
 * Where the open month is expected to close, USD. Subscriptions bill in the
 * month's first days, so most of it is booked already and the rest is
 * services still to come: a forecast, not the booked days paced out.
 */
// prettier-ignore
export const OPEN_FORECAST: Record<PlanId, number> = {
  growth:     55_300,
  starter:    27_900,
  onboarding: 22_400,
  advisory:   21_600,
  scale:      10_200,
}

/* ------------------------------------------------------------------ *
 * 真数据路径（首页采购趋势）：服务端只传可序列化的数字与文案，图标在
 * 客户端按原 demo 的五个位置补回。版式、色板、图型一律复用原 chart-9。
 * ------------------------------------------------------------------ */

/** 真数据的五个渠道沿用 demo 的五个色值，不新增任何 hex / CSS 变量。 */
export const REVENUE_PLAN_COLORS = REVENUE_PLANS.map((plan) => plan.color)

export interface ChartDataPlan {
  id: string
  name: string
  color: string
}

/** 服务端 → 客户端的可序列化契约（不含 Logo 组件）。 */
export interface ChartDataPayload {
  year: number
  /** "month"=YYYY-MM 逐月（原 chart-9）；"year"=YYYY 逐年。缺省按 month。 */
  granularity?: "month" | "year"
  /** 横轴刻度：月模式是 YYYY-MM，年模式是 YYYY。 */
  months: string[]
  plans: ChartDataPlan[]
  /** 每个渠道一个与 months 等长的序列，单位万元。 */
  revenue: Record<string, number[]>
  /** 上 period 的全渠道合计，单位万元；月模式=去年同月，年模式=上年同期覆盖月份。 */
  prev: Record<string, number>
  /** 最新期已结账时传 null：不画估算棱柱、不标 MTD。 */
  openMonth: string | null
  defaultMonth: string
  bookedThrough: string
  syncedAt: string
  fetchedAt: string
}

/** model.ts 与视觉组件消费的数据源；demo 路径由 model.ts 内的 DEMO_SOURCE 提供。 */
export interface ChartSource {
  plans: RevenuePlan[]
  /** 年模式：横轴刻度是 YYYY，文案用「年」；缺省为月模式。 */
  granularity?: "month" | "year"
  months: ChartMonth[]
  revenue: Record<string, readonly number[]>
  forecast: Record<string, number>
  prev: Record<string, number>
  openMonth: ChartMonth | null
  defaultMonth: ChartMonth
  bookedThrough: string
  syncedAt: string
  locale: "en" | "zh"
  ranges: { value: RangeKey; label: string; months: number }[]
}

const ZH_RANGES: ChartSource["ranges"] = [
  { value: "3m", label: "3 个月", months: 3 },
  { value: "6m", label: "6 个月", months: 6 },
]

/** 年模式沿用 demo 的两档区间，只把文案换成「年」；默认仍取最近 6 档。 */
const ZH_YEAR_RANGES: ChartSource["ranges"] = [
  { value: "3m", label: "3 年", months: 3 },
  { value: "6m", label: "6 年", months: 6 },
]

/** 把服务端的真数据补成 chart-9 能读的 source；图标按原五位顺序复用。 */
export function chartSourceOf(payload: ChartDataPayload): ChartSource {
  const yearMode = payload.granularity === "year"
  return {
    plans: payload.plans.map((plan, index) => ({
      ...plan,
      Logo: (REVENUE_PLANS[index] ?? REVENUE_PLANS[0]).Logo,
      id: plan.id as PlanId,
    })),
    granularity: payload.granularity,
    months: payload.months,
    revenue: payload.revenue,
    forecast: {},
    prev: payload.prev,
    openMonth: payload.openMonth,
    defaultMonth: payload.defaultMonth,
    bookedThrough: payload.bookedThrough,
    syncedAt: payload.syncedAt,
    locale: "zh",
    ranges: yearMode ? ZH_YEAR_RANGES : ZH_RANGES,
  }
}
