// The spend in view: every category and service with its cost, budget use
// and change, summed from the monthly line items in data.ts.
import {
  BUDGETS,
  CATEGORIES,
  CATEGORY_COLORS,
  CATEGORY_KEYS,
  HISTORY,
  MONTHS,
  RANGES,
  SERVICE_TONES,
  SERVICES,
  planDataOf,
  type CategoryKey,
  type RangeKey,
  type SortKey,
} from "./data"

export interface Row {
  key: string
  label: string
  color: string
  cost: number
  /** The same length of time just before. */
  previous: number
  /** Against the period before, as a share. */
  change: number
  /** Of the row's parent: every category, or the open category. */
  share: number
  /** Categories carry a budget for the range; services don't. */
  budget: number | null
  use: number | null
  /** A category's own key, or a service's category. */
  category: CategoryKey
}

export interface Spend {
  range: RangeKey
  total: number
  previous: number
  budget: number
  categories: Row[]
  /** Every service in catalog order, grouped by category. */
  services: Row[]
}

export type Status = "over" | "risk" | null

export const rangeOf = (key: RangeKey) =>
  RANGES.find((range) => range.value === key) ?? RANGES[0]

const sumOf = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0)

/** A service's cost over the range's last months, and over the months before. */
function costsOf(key: string, months: number) {
  const history = HISTORY[key] ?? []
  return {
    cost: sumOf(history.slice(MONTHS - months)),
    previous: sumOf(history.slice(MONTHS - 2 * months, MONTHS - months)),
  }
}

type PlanData = NonNullable<ReturnType<typeof planDataOf>>
function buildSpend(range: RangeKey, d: PlanData = planDataOf(2026)!): Spend {
  const { months } = rangeOf(range)
  const serviceCosts = d.services.map((service) => ({
    service,
    ...(() => { const h = d.history[service.key] ?? []; return { cost: h.slice(24 - months).reduce((a,b)=>a+b,0), previous: h.slice(24 - 2*months, 24 - months).reduce((a,b)=>a+b,0) } })(),
  }))
  const categoryCosts = d.keys.map((category) => {
    const members = serviceCosts.filter(
      (entry) => entry.service.category === category
    )
    return {
      category,
      cost: sumOf(members.map((entry) => entry.cost)),
      previous: sumOf(members.map((entry) => entry.previous)),
      budget: d.budgets[category] * months,
    }
  })
  const total = sumOf(categoryCosts.map((entry) => entry.cost))
  const tone = new Map<CategoryKey, number>()
  return {
    range,
    total,
    previous: sumOf(categoryCosts.map((entry) => entry.previous)),
    budget: sumOf(categoryCosts.map((entry) => entry.budget)),
    categories: categoryCosts.map((entry) => ({
      key: entry.category,
      label: d.categories[entry.category].label,
      color: d.colors[entry.category],
      cost: entry.cost,
      previous: entry.previous,
      change: entry.cost / entry.previous - 1,
      share: entry.cost / total,
      budget: entry.budget,
      use: entry.budget > 0 ? entry.cost / entry.budget : 0,
      category: entry.category,
    })),
    services: serviceCosts.map(({ service, cost, previous }) => {
      const parent =
        categoryCosts.find((entry) => entry.category === service.category)
          ?.cost ?? cost
      const step = tone.get(service.category) ?? 0
      tone.set(service.category, step + 1)
      return {
        key: service.key,
        label: service.label,
        color: `color-mix(in oklab, ${d.colors[service.category]} ${SERVICE_TONES[step] ?? 30}%, var(--card))`,
        cost,
        previous,
        change: cost / previous - 1,
        share: cost / parent,
        budget: null,
        use: null,
        category: service.category,
      }
    }),
  }
}

/** 按年份构建真数据；可传外部同源 plan（新方案）；无计划的年份返回 null。 */
export const buildSpendFor = (
  year: number,
  range: RangeKey,
  override?: import("../../../../features/reports-plan/data/annual-plans").AnnualPlan | null
): Spend | null => {
  const d = planDataOf(year, override)
  return d ? buildSpend(range, d) : null
}

/** Built once per range. */
export const SPEND: Record<RangeKey, Spend> = {
  y2026: buildSpend("y2026"),
}

/** Over budget past 100%, at risk from 90%. */
export const statusOf = (use: number | null): Status =>
  use === null ? null : use > 1 ? "over" : use >= 0.9 ? "risk" : null

/** The services of one category, in catalog order: largest first. */
export const servicesOf = (spend: Spend, category: CategoryKey) =>
  spend.services.filter((row) => row.category === category)

/** What a category has left to spend; negative once over. */
export const headroomOf = (row: Row) => (row.budget ?? row.cost) - row.cost

/** The panel's order; the rose keeps its own, so a sort never moves a
 *  wedge. Headroom puts the least left, and any overspend, first. */
export function sortRows(rows: Row[], sort: SortKey) {
  const value = (row: Row) =>
    sort === "headroom"
      ? -headroomOf(row)
      : sort === "budget"
        ? (row.use ?? 0)
        : row.cost
  return [...rows].sort((a, b) => value(b) - value(a))
}