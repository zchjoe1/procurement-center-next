/**
 * A brokerage account's daily closing balance over the year to Oct 16, 2026,
 * a benchmark index to compare it against, the ranges a reader can pick and
 * the latest quotes a refresh pulls in. Customize: replace `buildYear`.
 */
import { type ChartConfig } from "@/components/ui/chart"

/** The fixed demo date the balances run up to: a Friday close. */
export const AS_OF = Date.UTC(2026, 9, 16)
const DAY_MS = 86_400_000

/** One trading day's close; the benchmark is an index, rebased per range. */
export type DayClose = { time: number; balance: number; benchmark: number }

/** The balance a refresh reads for today, one quote per refresh, in turn. */
export const LIVE_QUOTES = [24847.83, 24869.41, 24855.02, 24881.76]

/** A seeded generator, so every load draws the same year. */
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** A year of weekday closes ending on `AS_OF` at the first live quote: a
 *  spring drawdown and a late summer rally over a steady drift. */
function buildYear(): DayClose[] {
  const random = seeded(183)
  const noise = () => (random() + random() + random() - 1.5) * 2
  const days: number[] = []
  for (let time = AS_OF - 364 * DAY_MS; time <= AS_OF; time += DAY_MS) {
    const weekday = new Date(time).getUTCDay()
    if (weekday !== 0 && weekday !== 6) days.push(time)
  }
  let balance = 1
  let index = 1
  const path = days.map((time, day) => {
    const drawdown = day > 118 && day < 146 ? -0.0042 : 0
    const rally = day > 196 && day < 224 ? 0.0034 : 0
    const market = 0.00034 + 0.0072 * noise()
    balance *= 1 + market + 0.0026 * noise() + drawdown + rally + 0.00022
    index *= 1 + market + drawdown * 0.8 + rally * 0.6
    return { time, balance, index }
  })
  const scale = LIVE_QUOTES[0] / path[path.length - 1].balance
  return path.map(({ time, balance, index }) => ({
    time,
    balance: Math.round(balance * scale * 100) / 100,
    benchmark: Math.round(index * 10000) / 10000,
  }))
}

export const YEAR = buildYear()

export type RangeKey = "1m" | "3m" | "ytd" | "1y"

/** Each range starts this many days back, or on Jan 1 for year to date. */
export const RANGES = [
  { value: "1m", label: "近2月", name: "最近两个月", from: AS_OF - 30 * DAY_MS },
  {
    value: "3m",
    label: "近3月",
    name: "最近三个月",
    from: AS_OF - 91 * DAY_MS,
  },
  { value: "ytd", label: "本年", name: "本年度", from: Date.UTC(2026, 0, 1) },
  { value: "1y", label: "近1年", name: "最近一年", from: AS_OF - 364 * DAY_MS },
] as const satisfies readonly {
  value: RangeKey
  label: string
  name: string
  from: number
}[]

export type ViewState = {
  range: RangeKey
  benchmark: boolean
  markers: boolean
  average: boolean
}

export const DEFAULT_VIEW: ViewState = {
  // 月度序列默认给全量（近 1 年），否则只显示 3 个点、看不出走势。
  range: "1y",
  benchmark: false,
  markers: true,
  average: false,
}

/** The portfolio line's default colour, and the swatches the picker
 *  offers. No red, green or slate: they read as loss, gain or benchmark. */
export const ACCENT_DEFAULT = "#7c3aed"
export const ACCENT_SWATCHES = [
  ACCENT_DEFAULT,
  "#4f46e5",
  "#0284c7",
  "#0d9488",
  "#d97706",
  "#db2777",
]

export const CHART_CONFIG = {
  // The block root sets this: the picked accent, else violet per theme.
  balance: { label: "Portfolio", color: "var(--chart-4-balance)" },
  benchmark: {
    label: "Benchmark",
    theme: {
      light: "var(--color-slate-400)",
      dark: "var(--color-slate-500)",
    },
  },
  average: { label: "Average", color: "var(--muted-foreground)" },
} satisfies ChartConfig

export type SeriesKey = keyof typeof CHART_CONFIG