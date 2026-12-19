import { labelOf, type AnyFigures, type Tone } from "./model"

export interface MonthBar {
  value: number
  base: number
  tone: Tone
  pct: number | null
}

export interface ChartModel {
  figures: AnyFigures
  label: string
  /** The month scale, low to high, $k; it spans zero. */
  domain: [number, number]
  ticks: number[]
  months: MonthBar[]
  /** The full year scale, shared by the base and outlook bars. */
  fyDomain: [number, number]
  /** One scale for every quarter's sum and base. */
  quarterDomain: [number, number]
}

/** A round step near a quarter of the range: 1, 2, 2.5 or 5 times a power of 10. */
function niceStep(range: number) {
  const rough = Math.max(range, 1) / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const unit = rough / power
  const nice =
    unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10
  return nice * power
}

/** A scale from just under the lowest value to just over the highest;
 *  ticks fall on whole steps inside it. */
function scaleOf(values: number[]): {
  domain: [number, number]
  ticks: number[]
} {
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const step = niceStep(high - low)
  const max = Math.max(high * 1.08, step)
  // A dip below zero gets a little floor, not a whole empty step.
  const min = low < 0 ? low * 1.3 : 0
  const ticks: number[] = []
  for (let tick = Math.ceil(min / step) * step; tick <= max; tick += step)
    ticks.push(tick === 0 ? 0 : tick)
  return { domain: [min, max], ticks }
}

export function buildChart(figures: AnyFigures): ChartModel {
  const months: MonthBar[] = figures.values.map((value, month) => ({
    value,
    base: figures.base[month]!,
    tone: figures.monthTones[month]!,
    pct: figures.monthPct[month]!,
  }))
  const { domain, ticks } = scaleOf(
    months.flatMap((bar) => [bar.value, bar.base])
  )
  // The sums ride their own scales but keep the months' zero line.
  const floor = domain[0] / domain[1]
  const aligned = ({ domain: [min, max] }: ReturnType<typeof scaleOf>) =>
    [Math.min(min, floor * max), max] as [number, number]
  return {
    figures,
    label: labelOf(figures),
    domain,
    ticks,
    months,
    fyDomain: aligned(scaleOf([figures.outlook, figures.baseFy])),
    quarterDomain: aligned(
      scaleOf([...figures.quarters, ...figures.quarterBase])
    ),
  }
}

/** A value's height on a domain, as a share of the plot from its floor. */
export const shareOf = (value: number, [min, max]: [number, number]) =>
  ((value - min) / (max - min || 1)) * 100
