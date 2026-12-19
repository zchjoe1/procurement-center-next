import type { ChartConfig } from "@/components/ui/chart"

/** 图表口径：每月合格率 = 合格批次 /（合格批次 + 不合格批次）。 */
/** 目标合格率（%），低于此线的月份视为需改善。 */
export const RESERVE_FLOOR = 97.5
/** 窗口开始前的基准合格率（%），仅瀑布视图用作零点。 */
export const OPENING_BALANCE = 95.7

export const INFLOW_ITEMS = [
  { key: "steel", label: "钢材" },
  { key: "nonferrous", label: "有色金属" },
  { key: "scrap", label: "炉料辅料" },
] as const

export const OUTFLOW_ITEMS = [
  { key: "dimension", label: "尺寸偏差" },
  { key: "composition", label: "成分不合格" },
  { key: "office", label: "外观缺陷" },
  { key: "marketing", label: "包装标识" },
  { key: "taxes", label: "其他" },
] as const

export type InflowKey = (typeof INFLOW_ITEMS)[number]["key"]
export type OutflowKey = (typeof OUTFLOW_ITEMS)[number]["key"]

/** 构成区把五项不合格原因归为三类；导出仍保留全部五项。 */
export const OUTFLOW_GROUPS = [
  { key: "dimension", label: "尺寸偏差", items: ["dimension"] },
  { key: "composition", label: "成分不合格", items: ["composition"] },
  {
    key: "appearance",
    label: "外观缺陷",
    items: ["office", "marketing", "taxes"],
  },
] as const satisfies readonly {
  key: string
  label: string
  items: readonly OutflowKey[]
}[]

export type MonthRow = {
  /** ISO 月份，例如 "2026-08"。 */
  key: string
  inflows: Record<InflowKey, number>
  outflows: Record<OutflowKey, number>
}

// 每月批次数，按 INFLOW_ITEMS 再 OUTFLOW_ITEMS 的顺序；数值单位：批。
// prettier-ignore
const MONTHLY: [string, number, number, number, number, number, number, number, number][] = [
  ["2024-10", 812, 306, 118, 31, 14, 8, 2, 1],
  ["2024-11", 835, 312, 121, 28, 12, 7, 1, 1],
  ["2024-12", 848, 318, 124, 25, 11, 6, 1, 0],
  ["2025-01", 862, 324, 128, 22, 10, 5, 1, 0],
  ["2025-02", 871, 330, 130, 20, 9, 5, 0, 0],
  ["2025-03", 885, 336, 132, 19, 8, 4, 0, 0],
  ["2025-04", 892, 341, 135, 23, 9, 5, 1, 0],
  ["2025-05", 901, 347, 138, 18, 7, 4, 0, 0],
  ["2025-06", 915, 352, 141, 17, 6, 3, 0, 0],
  ["2025-07", 926, 358, 144, 16, 6, 3, 0, 0],
  ["2025-08", 934, 364, 146, 21, 8, 4, 1, 0],
  ["2025-09", 945, 370, 149, 15, 5, 3, 0, 0],
  ["2025-10", 958, 375, 151, 14, 5, 2, 0, 0],
  ["2025-11", 966, 381, 154, 19, 7, 3, 1, 0],
  ["2025-12", 978, 387, 157, 13, 4, 2, 0, 0],
  ["2026-01", 985, 392, 159, 12, 4, 2, 0, 0],
  ["2026-02", 993, 398, 162, 18, 6, 3, 0, 0],
  ["2026-03", 1004, 404, 165, 11, 3, 2, 0, 0],
  ["2026-04", 1012, 410, 168, 16, 5, 2, 1, 0],
  ["2026-05", 1024, 416, 171, 10, 3, 2, 0, 0],
  ["2026-06", 1032, 422, 174, 14, 4, 2, 0, 0],
  ["2026-07", 1041, 428, 177, 9, 3, 1, 0, 0],
  ["2026-08", 1050, 434, 180, 12, 4, 2, 0, 0],
  ["2026-09", 1062, 440, 183, 11, 3, 2, 0, 0],
]

export const MONTHS: MonthRow[] = MONTHLY.map(
  ([key, steel, nonferrous, scrap, ...out]) => ({
    key,
    inflows: { steel, nonferrous, scrap },
    outflows: {
      dimension: out[0],
      composition: out[1],
      office: out[2],
      marketing: out[3],
      taxes: out[4],
    },
  })
)

export type RangeKey = "6m" | "ytd" | "12m"

/** 窗口截至最新月份；对比窗口向前平移 back 个月。 */
export const RANGES = [
  {
    value: "6m",
    label: "近 6 个月",
    trigger: "6 个月",
    months: 6,
    back: 6,
    prior: "较前 6 个月",
  },
  {
    value: "ytd",
    label: "年初至今",
    trigger: "年初至今",
    months: 9,
    back: 12,
    prior: "较去年同期",
  },
  {
    value: "12m",
    label: "近 12 个月",
    trigger: "12 个月",
    months: 12,
    back: 12,
    prior: "较前 12 个月",
  },
] as const satisfies readonly {
  value: RangeKey
  label: string
  trigger: string
  months: number
  back: number
  prior: string
}[]

export type Range = (typeof RANGES)[number]

export type Granularity = "month" | "quarter"

export const GRANULARITIES = [
  { value: "month", label: "按月" },
  { value: "quarter", label: "按季" },
] as const satisfies readonly { value: Granularity; label: string }[]

export type ViewKey = "flows" | "waterfall"

export const VIEWS = [
  { value: "flows", label: "趋势", detail: "合格、不合格与合格率" },
  { value: "waterfall", label: "瀑布", detail: "期初到期末" },
] as const satisfies readonly {
  value: ViewKey
  label: string
  detail: string
}[]

export type SeriesKey = "inflow" | "outflow" | "net" | "balance"
export type LayerKey = SeriesKey | "reserve"
export type Layers = Record<LayerKey, boolean>

export const LAYERS = [
  { key: "inflow", label: "合格批次" },
  { key: "outflow", label: "不合格批次 ×10" },
  { key: "net", label: "净变化" },
  { key: "balance", label: "合格率曲线" },
  { key: "reserve", label: "目标线" },
] as const satisfies readonly { key: LayerKey; label: string }[]

export const SERIES_KEYS: SeriesKey[] = ["inflow", "outflow", "net", "balance"]

/** 瀑布视图只画目标线，其余图层仅趋势视图可用。 */
export const WATERFALL_LAYERS: LayerKey[] = ["reserve"]

/** 瀑布自身的图例：按方向分列，最后一柱是净变化。 */
export const BRIDGE_KEYS = [
  { key: "rise", label: "上升" },
  { key: "fall", label: "下降" },
  { key: "close", label: "净变化" },
] as const satisfies readonly { key: string; label: string }[]

export const DEFAULT_VIEW: ViewKey = "flows"
export const DEFAULT_RANGE: RangeKey = "12m"
export const DEFAULT_GRANULARITY: Granularity = "month"
export const DEFAULT_LAYERS: Layers = {
  inflow: true,
  outflow: true,
  net: true,
  balance: true,
  reserve: true,
}

// 青绿、玫红、紫色在明暗两套主题下都通过配色检查。
export const chartConfig = {
  inflow: {
    label: "合格批次",
    theme: { light: "var(--color-teal-500)", dark: "var(--color-teal-600)" },
  },
  outflow: {
    label: "不合格批次",
    theme: { light: "var(--color-rose-400)", dark: "var(--color-rose-500)" },
  },
  net: { label: "净变化", color: "var(--foreground)" },
  balance: {
    label: "合格率曲线",
    theme: {
      light: "var(--color-violet-500)",
      dark: "var(--color-violet-500)",
    },
  },
  rise: {
    label: "上升",
    theme: { light: "var(--color-teal-500)", dark: "var(--color-teal-600)" },
  },
  fall: {
    label: "下降",
    theme: { light: "var(--color-rose-400)", dark: "var(--color-rose-500)" },
  },
} satisfies ChartConfig
