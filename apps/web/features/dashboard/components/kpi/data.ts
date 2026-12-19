/**
 * The KPI row's demo figures, in the shape ReUI solution-bookings-4's tiles
 * read: one record per period, the board's current one in the middle of the
 * chart, actuals before it and the plan ahead of it. Margin's period is a
 * month, and its current month is the dashboard's, November 2026.
 */

/** The month the tiles read as "this month": the dashboard's Nov 04, 2026. */
export const REFERENCE_MONTH = new Date(2026, 10, 1)

export interface MonthFigures {
  /** The first of the month. */
  month: Date
  /** Booked net revenue in USD. */
  netRevenue: number
  plan: number
  grossProfit: number
  /** Gross profit over net revenue, 0-100 with one decimal. */
  grossMargin: number
  marginTarget: number
  /** Cash on hand at month end, and the month's cash out (gross burn), in
   *  USD. Through October 2026, the last closed month, both are the Cash
   *  Flow page's month-end balance and cash out
   *  (features/cash-flow/components/data.ts), and its test holds them equal.
   *  November, the month under way, is cash on hand on Nov 04: October's
   *  close and the subscriptions billed in the month's first days, less its
   *  first payments; its burn is the month's forecast. The months after are
   *  the plan. */
  cash: number
  burn: number
  /** Share of invoices paid by their due date, 0-100 with one decimal. */
  onTime: number
  pastDue: number
  /** Days sales outstanding. */
  dso: number
}

/** Nov 2025 to Jun 2027: a year back for the year-on-year compare, and the plan ahead. */
export const MONTHS: MonthFigures[] = [
  // prettier-ignore
  { month: new Date(2025, 10, 1), netRevenue: 98500, plan: 96000, grossProfit: 67177, grossMargin: 68.2, marginTarget: 67.0, cash: 2362350, burn: 121000, onTime: 84.1, pastDue: 41000, dso: 44 },
  // prettier-ignore
  { month: new Date(2025, 11, 1), netRevenue: 104200, plan: 98000, grossProfit: 71794, grossMargin: 68.9, marginTarget: 67.0, cash: 2354550, burn: 122000, onTime: 85.6, pastDue: 39000, dso: 43 },
  // prettier-ignore
  { month: new Date(2026, 0, 1), netRevenue: 96900, plan: 100000, grossProfit: 65311, grossMargin: 67.4, marginTarget: 67.5, cash: 2337450, burn: 124000, onTime: 81.2, pastDue: 44000, dso: 46 },
  // prettier-ignore
  { month: new Date(2026, 1, 1), netRevenue: 101300, plan: 104000, grossProfit: 69492, grossMargin: 68.6, marginTarget: 67.5, cash: 2324750, burn: 124000, onTime: 83.8, pastDue: 42000, dso: 44 },
  // prettier-ignore
  { month: new Date(2026, 2, 1), netRevenue: 108700, plan: 110000, grossProfit: 75546, grossMargin: 69.5, marginTarget: 68.0, cash: 2318450, burn: 125000, onTime: 86.1, pastDue: 38000, dso: 42 },
  // prettier-ignore
  { month: new Date(2026, 3, 1), netRevenue: 117400, plan: 118000, grossProfit: 82297, grossMargin: 70.1, marginTarget: 68.0, cash: 2319850, burn: 126000, onTime: 84.9, pastDue: 40000, dso: 43 },
  // prettier-ignore
  { month: new Date(2026, 4, 1), netRevenue: 131200, plan: 124000, grossProfit: 92102, grossMargin: 70.2, marginTarget: 68.5, cash: 2334050, burn: 127000, onTime: 82.4, pastDue: 43000, dso: 45 },
  // prettier-ignore
  { month: new Date(2026, 5, 1), netRevenue: 137800, plan: 126000, grossProfit: 98940, grossMargin: 71.8, marginTarget: 68.5, cash: 2354850, burn: 127000, onTime: 87.9, pastDue: 34000, dso: 40 },
  // prettier-ignore
  { month: new Date(2026, 6, 1), netRevenue: 132000, plan: 128000, grossProfit: 91608, grossMargin: 69.4, marginTarget: 69.0, cash: 2367850, burn: 129000, onTime: 80.6, pastDue: 46000, dso: 47 },
  // prettier-ignore
  { month: new Date(2026, 7, 1), netRevenue: 132400, plan: 129000, grossProfit: 93474, grossMargin: 70.6, marginTarget: 69.0, cash: 2381250, burn: 129000, onTime: 85.3, pastDue: 39000, dso: 42 },
  // prettier-ignore
  { month: new Date(2026, 8, 1), netRevenue: 124900, plan: 127000, grossProfit: 90428, grossMargin: 72.4, marginTarget: 69.5, cash: 2386150, burn: 130000, onTime: 87.2, pastDue: 35000, dso: 39 },
  // prettier-ignore
  { month: new Date(2026, 9, 1), netRevenue: 113850, plan: 121000, grossProfit: 80264, grossMargin: 70.5, marginTarget: 69.5, cash: 2380000, burn: 130000, onTime: 88.5, pastDue: 31000, dso: 37 },
  // prettier-ignore
  { month: new Date(2026, 10, 1), netRevenue: 128420, plan: 118030, grossProfit: 92334, grossMargin: 71.9, marginTarget: 70.0, cash: 2410000, burn: 131000, onTime: 86.4, pastDue: 36000, dso: 38 },
  // prettier-ignore
  { month: new Date(2026, 11, 1), netRevenue: 121300, plan: 120000, grossProfit: 87700, grossMargin: 72.3, marginTarget: 70.5, cash: 2403000, burn: 135000, onTime: 84.8, pastDue: 39000, dso: 40 },
  // prettier-ignore
  { month: new Date(2027, 0, 1), netRevenue: 123400, plan: 121000, grossProfit: 90205, grossMargin: 73.1, marginTarget: 70.5, cash: 2332000, burn: 138000, onTime: 83.6, pastDue: 41000, dso: 41 },
  // prettier-ignore
  { month: new Date(2027, 1, 1), netRevenue: 119800, plan: 122000, grossProfit: 87214, grossMargin: 72.8, marginTarget: 71.0, cash: 2387000, burn: 138000, onTime: 86.1, pastDue: 37000, dso: 39 },
  // prettier-ignore
  { month: new Date(2027, 2, 1), netRevenue: 125600, plan: 123000, grossProfit: 92442, grossMargin: 73.6, marginTarget: 71.0, cash: 2312000, burn: 141000, onTime: 85.0, pastDue: 38000, dso: 40 },
  // prettier-ignore
  { month: new Date(2027, 3, 1), netRevenue: 124100, plan: 124000, grossProfit: 90841, grossMargin: 73.2, marginTarget: 71.5, cash: 2383000, burn: 141000, onTime: 87.2, pastDue: 35000, dso: 38 },
  // prettier-ignore
  { month: new Date(2027, 4, 1), netRevenue: 126900, plan: 125000, grossProfit: 93652, grossMargin: 73.8, marginTarget: 71.5, cash: 2302000, burn: 143000, onTime: 85.9, pastDue: 37000, dso: 39 },
  // prettier-ignore
  { month: new Date(2027, 5, 1), netRevenue: 125200, plan: 126000, grossProfit: 91897, grossMargin: 73.4, marginTarget: 72.0, cash: 2374000, burn: 143000, onTime: 86.8, pastDue: 36000, dso: 38 },
]

/** Months of cash at the month's burn, with one decimal. */
export const runwayOf = (figures: MonthFigures) =>
  figures.burn ? Math.round((figures.cash / figures.burn) * 10) / 10 : 0

export const addMonths = (date: Date, months: number) =>
  new Date(date.getFullYear(), date.getMonth() + months, 1)

const sameMonth = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()

const EMPTY_MONTH = (month: Date): MonthFigures => ({
  month,
  netRevenue: 0,
  plan: 0,
  grossProfit: 0,
  grossMargin: 0,
  marginTarget: 0,
  cash: 0,
  burn: 0,
  onTime: 0,
  pastDue: 0,
  dso: 0,
})

/** One month's figures; a month outside the demo reads as zero. */
export function monthFigures(date: Date): MonthFigures {
  const month = new Date(date.getFullYear(), date.getMonth(), 1)
  return (
    MONTHS.find((item) => sameMonth(item.month, month)) ?? EMPTY_MONTH(month)
  )
}

/** Months before and after the current one that a tile chart spans. */
export const CHART_WINDOWS = {
  7: { back: 3, ahead: 3 },
  14: { back: 6, ahead: 7 },
} as const

export type ChartWindow = keyof typeof CHART_WINDOWS

/** The chart's months, oldest first; the current month sits at index `back`. */
export function monthSeries(
  current: Date,
  window: ChartWindow
): MonthFigures[] {
  const { back, ahead } = CHART_WINDOWS[window]
  return Array.from({ length: back + ahead + 1 }, (_, index) =>
    monthFigures(addMonths(current, index - back))
  )
}
