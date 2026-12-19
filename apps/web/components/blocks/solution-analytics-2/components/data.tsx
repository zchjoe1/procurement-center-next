import { type ChartConfig } from "@/components/ui/chart"

export type ReportingPeriod = "7d" | "30d" | "90d"

export type TrendPeriodKey = "6m" | "12m" | "2y"

export type SegmentFilter =
  | "all"
  | "trial-workspaces"
  | "expansion-accounts"
  | "invite-teams"
  | "dormant-admins"

export type FeatureSegment = Exclude<SegmentFilter, "all">

export type TrendDirection = "up" | "down"

export type ActivityState = "secondary" | "warning"

export interface ReportPerson {
  id: string
  name: string
  role: string
  initials: string
  avatar?: string
}

export interface AdoptionOverviewMetric {
  label: string
  value: string
  trend: number
  trendDir: TrendDirection
}

export interface AdoptionActivityItem {
  text: string
  date: string
  state: ActivityState
  color: string
}

export interface AdoptionTrendPoint {
  month: string
  value: number
}

export const REPORTING_PERIODS: { value: ReportingPeriod; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
]

export const SEGMENT_OPTIONS: { value: SegmentFilter; label: string }[] = [
  { value: "all", label: "All segments" },
  { value: "trial-workspaces", label: "Trial workspaces" },
  { value: "expansion-accounts", label: "Expansion accounts" },
  { value: "invite-teams", label: "Invite driven teams" },
  { value: "dormant-admins", label: "Dormant admins" },
]

export const SEGMENT_LABELS: Record<SegmentFilter, string> = {
  all: "All segments",
  "trial-workspaces": "Trial workspaces",
  "expansion-accounts": "Expansion accounts",
  "invite-teams": "Invite driven teams",
  "dormant-admins": "Dormant admins",
}

export function isReportingPeriod(value: string): value is ReportingPeriod {
  return REPORTING_PERIODS.some((option) => option.value === value)
}

export function isSegmentFilter(value: string): value is SegmentFilter {
  return SEGMENT_OPTIONS.some((option) => option.value === value)
}

export function isTrendPeriod(value: string): value is TrendPeriodKey {
  return ADOPTION_TREND_OPTIONS.some((option) => option.value === value)
}

export const REPORT_META = {
  product: "Aster Insights",
  org: "Aster Cloud",
  updatedAt: "09:20",
  eventWindow: "412k events",
  exportWindow: "31s CSV",
}

export const PEOPLE: ReportPerson[] = [
  {
    id: "mira-stone",
    name: "Mira Stone",
    role: "Product analytics lead",
    initials: "MS",
    avatar:
      "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "leo-grant",
    name: "Leo Grant",
    role: "Growth product manager",
    initials: "LG",
    avatar:
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "nora-vale",
    name: "Nora Vale",
    role: "Lifecycle analyst",
    initials: "NV",
    avatar:
      "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "theo-park",
    name: "Theo Park",
    role: "Experiment owner",
    initials: "TP",
    avatar:
      "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "sana-qureshi",
    name: "Sana Qureshi",
    role: "Data quality engineer",
    initials: "SQ",
    avatar:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "iris-vale",
    name: "Iris Vale",
    role: "Support insights owner",
    initials: "IV",
  },
]

export const USER = PEOPLE[0]!

export const ADOPTION_OVERVIEW_METRICS: AdoptionOverviewMetric[] = [
  {
    label: "Events",
    value: "412k",
    trend: 13,
    trendDir: "up",
  },
  {
    label: "Adoption",
    value: "74%",
    trend: 7,
    trendDir: "up",
  },
  {
    label: "Watch",
    value: "2",
    trend: 3,
    trendDir: "down",
  },
]

export const ADOPTION_PROGRESS = 74

export const ADOPTION_ACTIVITY: AdoptionActivityItem[] = [
  {
    text: "FEA-118 reached 74% adoption.",
    date: "09:20",
    state: "secondary",
    color: "text-emerald-500",
  },
  {
    text: "286k invite events processed.",
    date: "09:18",
    state: "secondary",
    color: "text-emerald-500",
  },
  {
    text: "Checklist nudge fell to 35%.",
    date: "08:41",
    state: "warning",
    color: "text-destructive",
  },
]

export const ADOPTION_TREND_CONFIG: ChartConfig = {
  value: {
    label: "Adoption",
    color: "var(--color-violet-500)",
  },
}

export const ADOPTION_TREND_PERIODS: Record<
  TrendPeriodKey,
  { key: TrendPeriodKey; label: string; dateRange: string }
> = {
  "6m": { key: "6m", label: "6 months", dateRange: "Jan 15 to Jun 15" },
  "12m": { key: "12m", label: "12 months", dateRange: "Jul 01 to Jun 15" },
  "2y": { key: "2y", label: "2 years", dateRange: "Jun 2024 to Jun 2026" },
}

export const ADOPTION_TREND_OPTIONS: {
  label: string
  value: TrendPeriodKey
}[] = [
  { label: "6 months", value: "6m" },
  { label: "12 months", value: "12m" },
  { label: "2 years", value: "2y" },
]

export const ADOPTION_TREND_DATA: AdoptionTrendPoint[] = [
  { month: "JUL", value: 38 },
  { month: "AUG", value: 41 },
  { month: "SEP", value: 44 },
  { month: "OCT", value: 47 },
  { month: "NOV", value: 50 },
  { month: "DEC", value: 54 },
  { month: "JAN", value: 57 },
  { month: "FEB", value: 61 },
  { month: "MAR", value: 64 },
  { month: "APR", value: 68 },
  { month: "MAY", value: 71 },
  { month: "JUN", value: 74 },
]