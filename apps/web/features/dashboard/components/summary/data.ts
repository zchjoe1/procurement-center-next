import { USER } from "@/components/app-shell/data"

/**
 * The margin summary's demo figures, in the shape ReUI solution-travel-2's
 * trip summary reads: priced lines grouped under a few headings. A line is a
 * plan's revenue and cost in one channel for November 2026 to date: the
 * month's invoices in the queue (../data.tsx), added up, which together are
 * the KPI row's month (../kpi/data.ts). Paid invoices and disputes are not
 * here: they are counted live on the queue.
 */

/** The margin the month should hold, the KPI row's November target. */
export const MARGIN_TARGET = 0.7

export type Person = { name: string; avatar?: string }

export const SUMMARY = {
  /** The month the summary reads and publishes. */
  period: "Nov 2026",
  /** Names the export. */
  fileStem: "margin-summary-2026-11",
  /** Who the published summary goes to; the first is the shell's account. */
  reviewers: [
    { name: USER.name, avatar: USER.avatar },
    // The notifications feed's @anika, on Margin's finance team.
    {
      name: "Anika Rao",
      avatar:
        "https://images.unsplash.com/photo-1485893086445-ed75865251e0?w=96&h=96&dpr=2&q=80",
    },
  ] satisfies Person[],
}

export type MarginLine = {
  id: string
  /** One of the invoice catalog's channels. */
  channel: string
  /** One of the invoice catalog's plans. */
  plan: string
  /** Net revenue and its cost of revenue for the month to date, in USD. */
  revenue: number
  cost: number
}

// In the catalog's channel order, largest first. Each line's revenue is the
// invoice queue's month for that plan in that channel (../data.tsx), so the
// summary, the queue and the KPI row agree; the cost is the demo's. Two
// channels sit under the target on purpose.
// prettier-ignore
export const MARGIN_LINES: MarginLine[] = [
  { id: "ln-101", channel: "Direct",      plan: "Growth Plan",       revenue: 34_230, cost: 7_190 },
  { id: "ln-102", channel: "Direct",      plan: "Starter Plan",      revenue: 14_500, cost: 3_920 },
  { id: "ln-103", channel: "Direct",      plan: "Advisory Retainer", revenue:  4_020, cost: 1_290 },

  { id: "ln-104", channel: "Partner",     plan: "Growth Plan",       revenue: 19_560, cost: 5_380 },
  { id: "ln-105", channel: "Partner",     plan: "Advisory Retainer", revenue: 14_740, cost: 4_700 },

  { id: "ln-106", channel: "Marketplace", plan: "Starter Plan",      revenue: 12_760, cost: 3_790 },
  { id: "ln-107", channel: "Marketplace", plan: "Scale Plan",        revenue:  9_570, cost: 2_810 },
  { id: "ln-108", channel: "Marketplace", plan: "Onboarding Pack",   revenue:  3_570, cost: 1_500 },

  { id: "ln-109", channel: "Reseller",    plan: "Onboarding Pack",   revenue: 15_470, cost: 5_506 },
]
