import {
  actualOf,
  budgetOf,
  figuresOf,
  forecastAmountsOf,
  forecastOf,
  type Figures,
  type SpendEntry,
} from "./budget-math"
import { TODAY, type Line } from "./data"
import { dateOf, formatHours, formatMonth, isoOf } from "./format"

const DAY_MS = 86_400_000

export const dayNumber = (day: string) => dateOf(day).getTime() / DAY_MS

export const addDays = (day: string, days: number) =>
  isoOf(new Date(dateOf(day).getTime() + days * DAY_MS))

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** Hours past the plan stretch the window at the planned pace; licenses and
 *  fees keep their dates. An open line never finishes before today. */
export function forecastEndOf(line: Line) {
  if (line.status === "done") return line.end
  const span = dayNumber(line.end) - dayNumber(line.start)
  const finish =
    line.plan.hours === 0
      ? line.end
      : addDays(
          line.start,
          Math.round((span * forecastAmountsOf(line).hours) / line.plan.hours)
        )
  return finish < TODAY ? TODAY : finish
}

/** Share of the planned window already behind us. */
export const timeUsedOf = (line: Pick<Line, "start" | "end">) =>
  clamp01(
    (dayNumber(TODAY) - dayNumber(line.start)) /
      Math.max(1, dayNumber(line.end) - dayNumber(line.start))
  )

/** Share of the budget already spent. */
export const budgetUsedOf = (line: Line) => {
  const budget = budgetOf(line)
  return budget === 0 ? 0 : actualOf(line) / budget
}

// ── Health ──

/** Over: the forecast passes the budget. Ahead: money goes more than ten
 *  points faster than time. */
export type Health = "over" | "ahead" | "ok" | "done" | "idle"

export const HEALTH_LABEL: Record<Health, string> = {
  over: "Over budget",
  ahead: "Spending ahead of time",
  ok: "On track",
  done: "Done",
  idle: "Not started",
}

function healthOf(
  figures: Figures,
  timeUsed: number,
  done: boolean,
  started: boolean
): Health {
  if (figures.forecast > figures.budget) return "over"
  if (done) return "done"
  if (!started) return "idle"
  const spent = figures.budget === 0 ? 0 : figures.actual / figures.budget
  return spent > timeUsed + 0.1 ? "ahead" : "ok"
}

export const lineHealthOf = (line: Line) =>
  healthOf(
    {
      budget: budgetOf(line),
      actual: actualOf(line),
      forecast: forecastOf(line),
    },
    timeUsedOf(line),
    line.status === "done",
    line.status !== "notStarted"
  )

// ── Groups ──

/** A group's span from its first start to its latest forecast finish, and
 *  its health over all its lines. */
interface GroupSummary {
  start: string
  end: string
  health: Health
}

export function groupSummaryOf(members: Line[]): GroupSummary | null {
  if (members.length === 0) return null
  const figures = figuresOf(members)
  const start = members.map((line) => line.start).sort()[0]
  const end = members.map(forecastEndOf).sort().reverse()[0]
  return {
    start,
    end,
    health: healthOf(
      figures,
      timeUsedOf({ start, end }),
      members.every((line) => line.status === "done"),
      members.some((line) => line.status !== "notStarted")
    ),
  }
}

// ── The project window, for the grid's schedule column ──

export interface Window {
  start: string
  end: string
  /** First day of each month inside the window. */
  months: string[]
}

/** From the first of the earliest month to the end of the latest forecast. */
export function windowOf(lines: Line[]): Window {
  const starts = lines.map((line) => line.start).sort()
  const ends = lines.map(forecastEndOf).sort()
  const first = dateOf(starts[0] ?? TODAY)
  first.setUTCDate(1)
  const last = dateOf(ends[ends.length - 1] ?? TODAY)
  last.setUTCMonth(last.getUTCMonth() + 1, 1)
  const months: string[] = []
  for (const month = new Date(first); month < last;) {
    months.push(isoOf(month))
    month.setUTCMonth(month.getUTCMonth() + 1)
  }
  return { start: isoOf(first), end: isoOf(last), months }
}

/** A day's place across the window, 0 to 100. */
export const percentOf = (window: Window, day: string) =>
  ((dayNumber(day) - dayNumber(window.start)) /
    (dayNumber(window.end) - dayNumber(window.start))) *
  100

/** The Friday that closes the week of `day`. */
export const fridayOf = (day: string) =>
  addDays(day, (5 - dateOf(day).getUTCDay() + 7) % 7)

/** What is still to bill, dated: hours evenly by week up to the forecast
 *  finish, license months on their dates, a fee's balance on delivery. */
export function aheadOf(line: Line): SpendEntry[] {
  const { actual, left, plan } = line
  const entries: SpendEntry[] = []
  const nextWeek = addDays(fridayOf(TODAY), 7)

  if (left.hours > 0) {
    const first =
      fridayOf(line.start) > nextWeek ? fridayOf(line.start) : nextWeek
    const ends = forecastEndOf(line)
    const finish = fridayOf(ends)
    const last = finish > first ? finish : first
    const weeks: string[] = []
    for (let week = first; week <= last; week = addDays(week, 7))
      weeks.push(week)
    let given = 0
    weeks.forEach((week, index) => {
      const share =
        index === weeks.length - 1
          ? left.hours - given
          : Math.round(left.hours / weeks.length)
      const hours = Math.max(0, Math.min(share, left.hours - given))
      given += hours
      if (hours === 0) return
      // The last week bills on the finish day when that comes before Friday.
      const day = week > ends && ends > TODAY ? ends : week
      entries.push({
        id: `${line.id}-a${index}`,
        kind: "hours",
        day,
        title: "Timesheet",
        detail: formatHours(hours),
        amount: hours * plan.rate,
      })
    })
  }

  if (left.qty > 0) {
    const monthly = plan.unit === "mo"
    for (let index = 0; index < (monthly ? left.qty : 1); index++) {
      const month = dateOf(line.start)
      month.setUTCMonth(month.getUTCMonth() + actual.qty + index)
      const day = monthly
        ? isoOf(month)
        : line.start > TODAY
          ? line.start
          : nextWeek
      entries.push({
        id: `${line.id}-al${index}`,
        kind: "license",
        day,
        title: "License invoice",
        detail: formatMonth(day),
        amount: (monthly ? 1 : left.qty) * plan.price,
      })
    }
  }

  if (left.fixed > 0) {
    // A delivery already due bills with the rest, next week.
    const ends = forecastEndOf(line)
    const day = ends > TODAY ? ends : nextWeek
    entries.push({
      id: `${line.id}-af`,
      kind: "fee",
      day,
      title: "Fee invoice",
      detail: "On delivery",
      amount: left.fixed,
    })
  }

  return entries
}
