import {
  PEOPLE,
  TODAY,
  UNITS,
  VENDORS,
  WORKSTREAMS,
  type Amounts,
  type Line,
  type Plan,
} from "./data"
import {
  dateOf,
  formatChange,
  formatCount,
  formatHours,
  formatMoney,
  formatMonth,
  formatQty,
  isoOf,
} from "./format"

/** Hours, licenses and fixed fee priced at the plan's rate and price. */
export const priceOf = (amounts: Amounts, plan: Plan) =>
  amounts.hours * plan.rate + amounts.qty * plan.price + amounts.fixed

export const budgetOf = (line: Line) => priceOf(line.plan, line.plan)

export const actualOf = (line: Line) => priceOf(line.actual, line.plan)

export const forecastOf = (line: Line) =>
  actualOf(line) + priceOf(line.left, line.plan)

/** Budget minus forecast: below zero is over budget. */
export const overUnderOf = (line: Line) => budgetOf(line) - forecastOf(line)

/** Hours, licenses and fixed fee the line will have used by its end. */
export const forecastAmountsOf = (line: Line): Amounts => ({
  hours: line.actual.hours + line.left.hours,
  qty: line.actual.qty + line.left.qty,
  fixed: line.actual.fixed + line.left.fixed,
})

/** Which part of the budget a line uses: hours, licenses, a fixed fee. */
interface Parts {
  hours: boolean
  qty: boolean
  fixed: boolean
}

export const partsOf = (line: Line): Parts => ({
  hours: line.plan.hours > 0 || line.actual.hours > 0,
  qty: line.plan.qty > 0 || line.actual.qty > 0,
  fixed: line.plan.fixed > 0 || line.actual.fixed > 0,
})

/** How the budget is built, in one phrase: "420 h × $165",
 *  "6 mo × $450 + $1,500", "$24,000 fixed". */
export function basisOf(line: Line) {
  const { plan } = line
  const parts: string[] = []
  if (plan.hours > 0)
    parts.push(`${formatCount(plan.hours)} h \u00d7 ${formatMoney(plan.rate)}`)
  if (plan.qty > 0)
    parts.push(
      `${formatQty(plan.qty, plan.unit)} \u00d7 ${formatMoney(plan.price)}`
    )
  if (plan.fixed > 0)
    parts.push(
      parts.length > 0
        ? formatMoney(plan.fixed)
        : `${formatMoney(plan.fixed)} fixed`
    )
  return parts.join(" + ")
}

// ── Why a line is over or under ──

export type DriverKind = keyof Amounts

export interface Driver {
  kind: DriverKind
  /** Forecast minus plan, in hours, units or dollars. */
  change: number
  /** The same change in dollars; above zero costs more than planned. */
  cost: number
}

/** The part that moves the line most against its plan. */
export function driverOf(line: Line): Driver | null {
  const forecast = forecastAmountsOf(line)
  const { plan } = line
  const drivers: Driver[] = [
    {
      kind: "hours",
      change: forecast.hours - plan.hours,
      cost: (forecast.hours - plan.hours) * plan.rate,
    },
    {
      kind: "qty",
      change: forecast.qty - plan.qty,
      cost: (forecast.qty - plan.qty) * plan.price,
    },
    {
      kind: "fixed",
      change: forecast.fixed - plan.fixed,
      cost: forecast.fixed - plan.fixed,
    },
  ]
  return drivers.reduce<Driver | null>(
    (top, driver) =>
      driver.cost !== 0 && (!top || Math.abs(driver.cost) > Math.abs(top.cost))
        ? driver
        : top,
    null
  )
}

/** "+32 h", "+2 mo", or "Fixed" when the fee moved: the figure beside it
 *  already says by how much. */
export function driverLabel(driver: Driver, line: Line) {
  if (driver.kind === "hours") return `${formatChange(driver.change)} h`
  if (driver.kind === "qty")
    return `${formatChange(driver.change)} ${UNITS[line.plan.unit].short}`
  return "Fixed"
}

/** "32 more hours than planned", for the reader who hears it. */
export function driverSpoken(driver: Driver, line: Line) {
  const more = driver.change > 0 ? "more" : "fewer"
  const size = Math.abs(driver.change)
  if (driver.kind === "hours")
    return `${formatCount(size)} ${more} hours than planned`
  if (driver.kind === "qty")
    return `${formatQty(size, line.plan.unit)} ${more} than planned`
  return `fixed fee ${driver.change > 0 ? "up" : "down"} ${formatMoney(size)}`
}

// ── Contingency moves ──

/** Dollars the line needs from the reserve; below zero it can give back. */
export const shortfallOf = (line: Line) => forecastOf(line) - budgetOf(line)

/** The plan that funds the forecast exactly, part by part. */
export function fundedPlanOf(line: Line): Plan {
  const forecast = forecastAmountsOf(line)
  return {
    ...line.plan,
    hours: forecast.hours,
    qty: forecast.qty,
    fixed: forecast.fixed,
  }
}

// ── Totals ──

export interface Figures {
  budget: number
  actual: number
  forecast: number
}

export const figuresOf = (lines: Line[]): Figures =>
  lines.reduce(
    (sum, line) => ({
      budget: sum.budget + budgetOf(line),
      actual: sum.actual + actualOf(line),
      forecast: sum.forecast + forecastOf(line),
    }),
    { budget: 0, actual: 0, forecast: 0 }
  )

// ── Lookup ──

/** "Kestrel & Vale", or "In-house, Anika Rao". */
export const vendorNameOf = (line: Line) =>
  line.ownerId
    ? `${VENDORS.inhouse.name}, ${PEOPLE[line.ownerId].name}`
    : VENDORS[line.vendorId].name

/** Name, id, vendor, owner or workstream. */
export function lineMatches(line: Line, query: string) {
  if (!query) return true
  return [
    line.name,
    line.id,
    VENDORS[line.vendorId].name,
    line.ownerId ? PEOPLE[line.ownerId].name : "",
    WORKSTREAMS[line.workstream].label,
  ].some((text) => text.toLowerCase().includes(query))
}

// ── Spend to date ──

export type SpendKind = "hours" | "license" | "fee"

export interface SpendEntry {
  id: string
  kind: SpendKind
  day: string
  title: string
  detail: string
  amount: number
}

const DAY_MS = 86_400_000

const addDays = (day: string, days: number) =>
  isoOf(new Date(dateOf(day).getTime() + days * DAY_MS))

/** The Friday that closes the week of `day`. */
const fridayOf = (day: string) =>
  addDays(day, (5 - dateOf(day).getUTCDay() + 7) % 7)

/** Weekly timesheets, monthly license invoices and fee invoices, newest
 *  first, rebuilt from the line's actuals. */
export function spendOf(line: Line): SpendEntry[] {
  const { actual, plan } = line
  const entries: SpendEntry[] = []
  const last = line.end < TODAY ? line.end : TODAY

  if (actual.hours > 0) {
    const weeks: string[] = []
    for (let friday = fridayOf(line.start); friday <= fridayOf(last);) {
      weeks.push(friday > last ? last : friday)
      friday = addDays(friday, 7)
    }
    // Near even but never flat: a real week runs a little over or under.
    const seed = Number(line.id.replace(/\D/g, ""))
    const weights = weeks.map(
      (_, index) => 1 + 0.18 * Math.sin(seed * 1.7 + index * 2.1)
    )
    const total = weights.reduce((sum, weight) => sum + weight, 0)
    let given = 0
    weeks.forEach((day, index) => {
      const share =
        index === weeks.length - 1
          ? actual.hours - given
          : Math.round((actual.hours * weights[index]) / total)
      const hours = Math.max(0, Math.min(share, actual.hours - given))
      given += hours
      if (hours === 0) return
      entries.push({
        id: `${line.id}-h${index}`,
        kind: "hours",
        day,
        title: "Timesheet",
        detail: `${formatHours(hours)} at ${formatMoney(plan.rate)}`,
        amount: hours * plan.rate,
      })
    })
  }

  if (actual.qty > 0) {
    if (plan.unit === "mo") {
      for (let index = 0; index < actual.qty; index++) {
        const month = dateOf(line.start)
        month.setUTCMonth(month.getUTCMonth() + index)
        const day = isoOf(month)
        entries.push({
          id: `${line.id}-l${index}`,
          kind: "license",
          day,
          title: "License invoice",
          detail: formatMonth(day),
          amount: plan.price,
        })
      }
    } else {
      entries.push({
        id: `${line.id}-l0`,
        kind: "license",
        day: line.start,
        title: "License invoice",
        detail: formatQty(actual.qty, plan.unit),
        amount: actual.qty * plan.price,
      })
    }
  }

  if (actual.fixed > 0) {
    const paidInFull = actual.fixed >= plan.fixed
    entries.push({
      id: `${line.id}-f0`,
      kind: "fee",
      day: paidInFull && line.end <= TODAY ? line.end : line.start,
      title: paidInFull ? "Fee invoice" : "Deposit invoice",
      detail: paidInFull
        ? "Fixed fee"
        : `${Math.round((actual.fixed / plan.fixed) * 100)}% of the fee`,
      amount: actual.fixed,
    })
  }

  return entries.sort((a, b) => b.day.localeCompare(a.day))
}
