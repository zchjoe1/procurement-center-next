/**
 * Demo data for Browser Usage: one product site's unique visitors by browser
 * over 7, 30 or 90 days to Oct 15, 2026, the same span before, and each
 * browser's version mix. Customize: `VISITS` and `VERSION_MIX`.
 */

/** The last full day the counts cover. */
export const AS_OF = Date.UTC(2026, 9, 15)

// Types

export type RangeKey = "7d" | "30d" | "90d"
export type ViewKey = "browser" | "engine"
export type BrowserKey =
  "chrome" | "safari" | "edge" | "firefox" | "samsung" | "other"
export type EngineKey = "blink" | "webkit" | "gecko" | "other"
export type LineKey = "0.5" | "1" | "2"

export interface Option<T extends string> {
  value: T
  label: string
}

/** Everything the toolbar can change about the view. */
export interface ViewState {
  range: RangeKey
  view: ViewKey
  compare: boolean
  line: LineKey
  includeOther: boolean
  /** The browser whose versions are open, or null for every browser. */
  drill: BrowserKey | null
}

// Catalog

export const BROWSERS: Record<
  BrowserKey,
  {
    label: string
    /** A narrow card's label, where the full one would crowd the row. */
    short?: string
    engine: EngineKey
    versions: string[] | null
  }
> = {
  chrome: {
    label: "品类一",
    engine: "blink",
    versions: ["156", "155", "154", "更早"],
  },
  safari: {
    label: "品类二",
    engine: "webkit",
    versions: ["27.0", "26.6", "26.5", "更早"],
  },
  edge: { label: "品类三", engine: "blink", versions: ["156", "155", "更早"] },
  firefox: {
    label: "品类四",
    engine: "gecko",
    versions: ["157", "156", "153", "更早"],
  },
  samsung: {
    label: "品类五",
    short: "品类五",
    engine: "blink",
    versions: ["30", "29", "更早"],
  },
  // Browsers each under 1% of visitors, so no version split.
  other: { label: "其他品类", engine: "other", versions: null },
}

export const ENGINES: Record<EngineKey, { label: string }> = {
  blink: { label: "甲类" },
  webkit: { label: "乙类" },
  gecko: { label: "丙类" },
  other: { label: "其他" },
}

/** Each browser's visitors in the range, then in the same span before. */
// prettier-ignore
export const VISITS: Record<RangeKey, Record<BrowserKey, [number, number]>> = {
  "7d":  { chrome: [28540, 26970],   safari: [10170, 9450],    edge: [4290, 4330],   firefox: [2505, 2670],   samsung: [1157, 1060],   other: [1542, 1610] },
  "30d": { chrome: [121380, 115600], safari: [42960, 40170],   edge: [18720, 19410], firefox: [10940, 11830], samsung: [4890, 4610],   other: [6510, 6920] },
  "90d": { chrome: [358900, 331600], safari: [126300, 117900], edge: [57100, 58300], firefox: [33800, 36900], samsung: [14200, 13100], other: [19600, 20800] },
}

/** Each browser's version mix, newest first; longer ranges keep more old ones. */
// prettier-ignore
export const VERSION_MIX: Record<RangeKey, Record<Exclude<BrowserKey, "other">, number[]>> = {
  "7d":  { chrome: [0.66, 0.22, 0.06, 0.06], safari: [0.48, 0.34, 0.1, 0.08],  edge: [0.71, 0.21, 0.08], firefox: [0.52, 0.24, 0.16, 0.08], samsung: [0.58, 0.31, 0.11] },
  "30d": { chrome: [0.52, 0.31, 0.1, 0.07],  safari: [0.4, 0.38, 0.13, 0.09],  edge: [0.55, 0.33, 0.12], firefox: [0.45, 0.29, 0.17, 0.09], samsung: [0.5, 0.36, 0.14] },
  "90d": { chrome: [0.34, 0.3, 0.22, 0.14],  safari: [0.22, 0.43, 0.22, 0.13], edge: [0.36, 0.38, 0.26], firefox: [0.3, 0.33, 0.2, 0.17],   samsung: [0.38, 0.42, 0.2] },
}

// Colors: one hue per browser and engine; a browser's versions step down
// from its hue toward the card, newest boldest.

export const BROWSER_COLORS: Record<BrowserKey, string> = {
  chrome: "var(--color-indigo-500)",
  safari: "var(--color-sky-500)",
  edge: "var(--color-teal-500)",
  firefox: "var(--color-orange-500)",
  samsung: "var(--color-pink-500)",
  other: "var(--color-zinc-400)",
}

export const ENGINE_COLORS: Record<EngineKey, string> = {
  blink: "var(--color-indigo-500)",
  webkit: "var(--color-sky-500)",
  gecko: "var(--color-orange-500)",
  other: "var(--color-zinc-400)",
}

export const VERSION_TONES = [100, 72, 48, 28]

// Options

export const RANGES = [
  {
    value: "7d",
    label: "7天",
    name: "近 7 天",
    previous: "前 7 天",
    days: 7,
  },
  {
    value: "30d",
    label: "30天",
    name: "近 30 天",
    previous: "前 30 天",
    days: 30,
  },
  {
    value: "90d",
    label: "90天",
    name: "近 90 天",
    previous: "前 90 天",
    days: 90,
  },
] as const satisfies readonly (Option<RangeKey> & {
  name: string
  previous: string
  days: number
})[]

export const VIEWS: Option<ViewKey>[] = [
  { value: "browser", label: "按品类" },
  { value: "engine", label: "按类别" },
]

/** The share of all visitors a version needs to stay supported. */
export const LINES = [
  { value: "0.5", label: "0.5%", share: 0.005 },
  { value: "1", label: "1%", share: 0.01 },
  { value: "2", label: "2%", share: 0.02 },
] as const satisfies readonly (Option<LineKey> & { share: number })[]

export const DEFAULT_VIEW: ViewState = {
  range: "30d",
  view: "browser",
  compare: false,
  line: "1",
  includeOther: true,
  drill: null,
}

/** The tracking tag the empty state offers to copy. */
export const SNIPPET =
  '<script defer src="https://analytics.example.com/tag.js" data-site="acme-app"></script>'

/**
 * 真实数据形状，与 features/purchase-analysis/adapters.tsx 的
 * toCategoryPeriods 返回值结构一致（结构化类型，不需要 adapter 反向依赖本模块）。
 * 不传时 chart.tsx 仍走原来的 Browser Usage demo。
 */
export interface CategoryPeriodsData {
  periods: readonly {
    value: string
    label: string
    caption: string
    previous: string
  }[]
  inflows: Record<
    string,
    {
      total: number
      previousTotal: number
      /** 各品类吨数合计；计划页无实物吨位时不传。 */
      totalTons?: number
      sources: {
        key: string
        name: string
        amount: number
        previous: number
        /** 吨数，与供应商排行同一口径；计划页不传。 */
        tons?: number
      }[]
    }
  >
}