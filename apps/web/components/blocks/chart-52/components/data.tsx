import type { ChartConfig } from "@/components/ui/chart"

// ── Types ──

export type SeriesKey = "current" | "prior"

export type CurveKey = "smooth" | "straight"

export type TrendKey = "none" | "linear" | "average"

export type LayerKey = "points" | "fill" | "grid"

export type Granularity = "month" | "quarter"

export interface MonthLeads {
  month: string
  name: string
  current: number
  prior: number
}

export interface Option<T extends string> {
  value: T
  label: string
}

/** Everything the toolbar can change about the plot. */
export interface ViewState {
  granularity: Granularity
  compare: boolean
  curve: CurveKey
  layers: Record<LayerKey, boolean>
  trend: TrendKey
}

// ── Demo data ──

/** The year in focus and the year it is compared against. */
export const years = { current: 2025, prior: 2024 } as const

/** When the demo data last synced from the CRM. */
export const syncedAt = "1月6日 09:30"

// Inbound leads per month: form fills, demo requests and chat handoffs.
export const monthlyLeads: MonthLeads[] = [
  { month: "1月", name: "2025年1月", current: 398, prior: 352 },
  { month: "2月", name: "2025年2月", current: 431, prior: 381 },
  { month: "3月", name: "2025年3月", current: 506, prior: 404 },
  { month: "4月", name: "2025年4月", current: 488, prior: 436 },
  { month: "5月", name: "2025年5月", current: 547, prior: 428 },
  { month: "6月", name: "2025年6月", current: 529, prior: 459 },
  { month: "7月", name: "2025年7月", current: 468, prior: 392 },
  { month: "8月", name: "2025年8月", current: 452, prior: 371 },
  { month: "9月", name: "2025年9月", current: 583, prior: 448 },
  { month: "10月", name: "2025年10月", current: 641, prior: 497 },
  { month: "11月", name: "2025年11月", current: 612, prior: 521 },
  { month: "12月", name: "2025年12月", current: 503, prior: 437 },
]

/** 当年与对比年份，真数据由页面传入。 */
export interface Years {
  current: number
  prior: number
}

// ── Config ──

// The focal year in the widget accent over a soft fill; the prior year a
// quiet grey. The accent resolves on the card (value-faces.tsx).
export const chartConfig = {
  current: {
    label: String(years.current),
    color: "var(--leads-current)",
  },
  prior: {
    label: String(years.prior),
    color: "color-mix(in oklab, var(--muted-foreground) 50%, var(--card))",
  },
} satisfies ChartConfig

// ── Options ──

export const curveOptions: Option<CurveKey>[] = [
  { value: "smooth", label: "平滑" },
  { value: "straight", label: "直线" },
]

export const layerOptions: Option<LayerKey>[] = [
  { value: "points", label: "数据点" },
  { value: "fill", label: "面积填充" },
  { value: "grid", label: "网格线" },
]

export const trendOptions: Option<TrendKey>[] = [
  { value: "none", label: "无趋势线" },
  { value: "linear", label: "线性趋势" },
  { value: "average", label: "移动平均" },
]

export const granularityOptions: Option<Granularity>[] = [
  { value: "month", label: "月" },
  { value: "quarter", label: "季度" },
]

export const defaultView: ViewState = {
  granularity: "month",
  compare: true,
  curve: "smooth",
  layers: { points: true, fill: true, grid: true },
  trend: "linear",
}

// ── Accent ──

/** The default accent, teal-600; dark mode lifts it to teal-400. */
export const accentDefault = "#0d9488"

export const accentSwatches = [
  accentDefault,
  "#0284c7",
  "#059669",
  "#d97706",
  "#ea580c",
  "#e11d48",
  "#475569",
]