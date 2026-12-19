/**
 * Call analytics demo data: one row per agent per hour over the last 28 days.
 * Rows are generated once from callAgents and fixed load curves, so every total derives from them.
 * Customize: swap callVolumeData for hourly rows from your call analytics API.
 */
import { type ReactNode } from "react"

import { type ChartConfig } from "@/components/ui/chart"
import { ActivityIcon, ArrowUpDownIcon, BriefcaseBusinessIcon, CalendarDaysIcon, ClockIcon, CoffeeIcon, LayersIcon, MoonIcon, SunIcon } from "lucide-react"

export type MetricKey =
  "calls" | "avgDuration" | "totalCost" | "avgCost" | "llmCost" | "avgLlmCost"

export type RangeKey = "7d" | "14d" | "28d"
export type IntervalKey = "hourly" | "daily" | "weekly"
export type AgentGroup = "support" | "sales"
export type AgentScope = "all" | AgentGroup
export type HoursFilter = "all" | "business" | "after"
export type DaysFilter = "all" | "weekdays" | "weekends"
export type ChartToggle = "minMax" | "area" | "smooth"
export type AgentTone =
  "blue" | "violet" | "amber" | "emerald" | "rose" | "cyan" | "indigo"

export interface SelectOption<T extends string> {
  value: T
  label: string
}

export interface RangeOption extends SelectOption<RangeKey> {
  days: number
}

export interface IntervalOption extends SelectOption<IntervalKey> {
  minDays: number
  maxDays: number
}

export interface MenuOption<T extends string> extends SelectOption<T> {
  icon: ReactNode
}

export interface OverviewMetric {
  id: MetricKey
  label: string
  detail?: string
}

export interface CallAgent {
  id: string
  name: string
  group: AgentGroup
  tone: AgentTone
  dailyCalls: number
  avgTalkSeconds: number
  creditsPerMinute: number
  llmCostPerMinute: number
}

export interface CallDay {
  index: number
  label: string
  weekday: number
}

export interface CallRecord {
  agentId: string
  day: number
  hour: number
  calls: number
  talkSeconds: number
  credits: number
  llmCost: number
}

// customize: the demo window ends on this fixed day, so renders never read the clock.
const DEMO_END_DATE_UTC = Date.UTC(2026, 7, 24)
export const DEMO_DAY_COUNT = 28
const DAY_MS = 86_400_000
const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

export const businessHours = { start: 8, end: 18 }

export const rangeOptions: RangeOption[] = [
  { value: "7d", label: "Last 7 days", days: 7 },
  { value: "14d", label: "Last 14 days", days: 14 },
  { value: "28d", label: "Last 28 days", days: 28 },
]

// Hourly stays readable up to 14 days; weekly needs 4 full weeks of rows.
export const intervalOptions: IntervalOption[] = [
  { value: "hourly", label: "Hourly", minDays: 1, maxDays: 14 },
  { value: "daily", label: "Daily", minDays: 1, maxDays: 28 },
  { value: "weekly", label: "Weekly", minDays: 28, maxDays: 28 },
]

export const agentScopeOptions: SelectOption<AgentScope>[] = [
  { value: "all", label: "All agents" },
  { value: "support", label: "Support" },
  { value: "sales", label: "Sales" },
]

export const hoursFilterOptions: MenuOption<HoursFilter>[] = [
  {
    value: "all",
    label: "All Hours",
    icon: (
      <ClockIcon aria-hidden="true" />
    ),
  },
  {
    value: "business",
    label: "Business Hours",
    icon: (
      <SunIcon aria-hidden="true" />
    ),
  },
  {
    value: "after",
    label: "After Hours",
    icon: (
      <MoonIcon aria-hidden="true" />
    ),
  },
]

export const daysFilterOptions: MenuOption<DaysFilter>[] = [
  {
    value: "all",
    label: "All Days",
    icon: (
      <CalendarDaysIcon aria-hidden="true" />
    ),
  },
  {
    value: "weekdays",
    label: "Weekdays",
    icon: (
      <BriefcaseBusinessIcon aria-hidden="true" />
    ),
  },
  {
    value: "weekends",
    label: "Weekends",
    icon: (
      <CoffeeIcon aria-hidden="true" />
    ),
  },
]

export const chartToggleOptions: MenuOption<ChartToggle>[] = [
  {
    value: "minMax",
    label: "Min and Max",
    icon: (
      <ArrowUpDownIcon aria-hidden="true" />
    ),
  },
  {
    value: "area",
    label: "Area Fill",
    icon: (
      <LayersIcon aria-hidden="true" />
    ),
  },
  {
    value: "smooth",
    label: "Smooth Line",
    icon: (
      <ActivityIcon aria-hidden="true" />
    ),
  },
]

export const overviewMetrics: OverviewMetric[] = [
  { id: "calls", label: "Calls" },
  { id: "avgDuration", label: "Avg. duration" },
  { id: "totalCost", label: "Total cost", detail: "credits" },
  { id: "avgCost", label: "Avg. cost per call", detail: "credits" },
  { id: "llmCost", label: "Total LLM cost" },
  { id: "avgLlmCost", label: "Avg. LLM cost" },
]

// customize: dailyCalls is a weekday at full load; rates are per talk minute.
export const callAgents: CallAgent[] = [
  {
    id: "docs-support",
    name: "Docs Support Agent",
    group: "support",
    tone: "blue",
    dailyCalls: 29000,
    avgTalkSeconds: 196,
    creditsPerMinute: 0.14,
    llmCostPerMinute: 0.031,
  },
  {
    id: "website",
    name: "Website Agent",
    group: "sales",
    tone: "violet",
    dailyCalls: 17800,
    avgTalkSeconds: 132,
    creditsPerMinute: 0.16,
    llmCostPerMinute: 0.036,
  },
  {
    id: "billing-triage",
    name: "Billing Triage Agent",
    group: "support",
    tone: "amber",
    dailyCalls: 8200,
    avgTalkSeconds: 224,
    creditsPerMinute: 0.15,
    llmCostPerMinute: 0.034,
  },
  {
    id: "acme",
    name: "Acme Co.",
    group: "sales",
    tone: "emerald",
    dailyCalls: 5400,
    avgTalkSeconds: 118,
    creditsPerMinute: 0.18,
    llmCostPerMinute: 0.042,
  },
  {
    id: "store-assistant",
    name: "Store Assistant",
    group: "sales",
    tone: "rose",
    dailyCalls: 4900,
    avgTalkSeconds: 104,
    creditsPerMinute: 0.17,
    llmCostPerMinute: 0.038,
  },
  {
    id: "onboarding-coach",
    name: "Onboarding Coach v2.4 Advanced",
    group: "support",
    tone: "cyan",
    dailyCalls: 4600,
    avgTalkSeconds: 268,
    creditsPerMinute: 0.13,
    llmCostPerMinute: 0.028,
  },
  {
    id: "returns-concierge",
    name: "Returns Concierge Agent",
    group: "support",
    tone: "indigo",
    dailyCalls: 4100,
    avgTalkSeconds: 182,
    creditsPerMinute: 0.15,
    llmCostPerMinute: 0.033,
  },
]

// Relative call load per hour, 00:00 first: support peaks late morning, sales mid afternoon.
const hourlyLoad: Record<AgentGroup, number[]> = {
  support: [
    0.6, 0.4, 0.3, 0.3, 0.4, 0.8, 1.6, 3.2, 5.6, 7.4, 7.9, 7.6, 6.8, 6.9, 7.2,
    6.9, 6.1, 5, 3.9, 3.1, 2.6, 2, 1.4, 0.9,
  ],
  sales: [
    0.3, 0.2, 0.2, 0.2, 0.3, 0.5, 1, 2.2, 4.3, 6.1, 7, 7.3, 7, 7.6, 8.1, 8.2,
    7.6, 6.4, 4.8, 3.6, 2.7, 1.9, 1.1, 0.6,
  ],
}

// Day of week multiplier, Sunday first to match getUTCDay().
const weekdayLoad = [0.62, 1.06, 1.1, 1.08, 1.04, 0.97, 0.69]

export const callDays: CallDay[] = Array.from(
  { length: DEMO_DAY_COUNT },
  (_, index) => {
    const date = new Date(
      DEMO_END_DATE_UTC - (DEMO_DAY_COUNT - 1 - index) * DAY_MS
    )
    return {
      index,
      label: `${date.getUTCDate()} ${MONTH_LABELS[date.getUTCMonth()]}`,
      weekday: date.getUTCDay(),
    }
  }
)

function hourShares(group: AgentGroup) {
  const weights = hourlyLoad[group]
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  return weights.map((weight) => weight / total)
}

export const callVolumeData: CallRecord[] = callAgents.flatMap(
  (agent, agentIndex) => {
    const shares = hourShares(agent.group)

    return callDays.flatMap((day) => {
      // Fixed wobble per agent and day: about 5% on volume, 4% on duration.
      const volumeWobble =
        1 + ((((agentIndex + 3) * (day.index + 7) * 37) % 11) - 5) / 100
      const durationWobble =
        1 + ((((agentIndex + 5) * (day.index + 3) * 29) % 9) - 4) / 100
      const trend = 0.92 + (0.08 * day.index) / (DEMO_DAY_COUNT - 1)
      const dayCalls =
        agent.dailyCalls * weekdayLoad[day.weekday] * trend * volumeWobble

      return shares.map((share, hour) => {
        const calls = Math.round(dayCalls * share)
        const talkSeconds = Math.round(
          calls * agent.avgTalkSeconds * durationWobble
        )

        return {
          agentId: agent.id,
          day: day.index,
          hour,
          calls,
          talkSeconds,
          credits: (talkSeconds / 60) * agent.creditsPerMinute,
          llmCost: (talkSeconds / 60) * agent.llmCostPerMinute,
        }
      })
    })
  }
)

export const callChartConfig = {
  calls: {
    label: "Calls",
    color: "var(--color-blue-600)",
  },
  avgDuration: {
    label: "Avg. duration",
    color: "var(--color-blue-600)",
  },
  totalCost: {
    label: "Total cost",
    color: "var(--color-blue-600)",
  },
  avgCost: {
    label: "Avg. cost per call",
    color: "var(--color-blue-600)",
  },
  llmCost: {
    label: "Total LLM cost",
    color: "var(--color-blue-600)",
  },
  avgLlmCost: {
    label: "Avg. LLM cost",
    color: "var(--color-blue-600)",
  },
} satisfies ChartConfig