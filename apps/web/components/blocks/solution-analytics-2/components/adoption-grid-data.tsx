import { type ReactNode } from "react"
import {
  PEOPLE,
  SEGMENT_LABELS,
  type FeatureSegment,
  type ReportPerson,
} from "./data"
import { RocketIcon, UsersIcon, BarChart3Icon, ZapIcon } from "lucide-react"

export type FeatureAreaId =
  | "onboarding"
  | "collaboration"
  | "insights"
  | "automation"

export type AdoptionCohort = "Trial" | "Growth" | "Scale"

export type AdoptionStatus = "Growing" | "Steady" | "At Risk"

export interface FeatureArea {
  id: FeatureAreaId
  name: string
  summary: string
  icon: ReactNode
  order: number
}

export interface FeatureUnit {
  id: string
  name: string
  code: string
  eventName: string
  areaId: FeatureAreaId
  owner: ReportPerson
  cohort: AdoptionCohort
  status: AdoptionStatus
  segment: FeatureSegment
  events: number
  momentum: number
  activeAt: string
  activeLabel: string
}

// ── Row union (TanStack nested rows: area group → feature leaf) ──

export interface AreaGroupRow {
  kind: "area"
  id: string
  area: FeatureArea
  subRows?: FeatureRow[]
}

export interface FeatureRow {
  kind: "feature"
  id: string
  area: FeatureArea
  feature: FeatureUnit
}

export type AdoptionRow = AreaGroupRow | FeatureRow

export const AREA_ORDER: FeatureAreaId[] = [
  "onboarding",
  "collaboration",
  "insights",
  "automation",
]

export const ADOPTION_COHORTS: AdoptionCohort[] = ["Trial", "Growth", "Scale"]

export const ADOPTION_STATUS_OPTIONS: AdoptionStatus[] = [
  "Growing",
  "Steady",
  "At Risk",
]

export const FEATURE_AREAS: FeatureArea[] = [
  {
    id: "onboarding",
    name: "Onboarding",
    summary: "Trial activation surfaces",
    order: 1,
    icon: (
      <RocketIcon className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
    ),
  },
  {
    id: "collaboration",
    name: "Collaboration",
    summary: "Team invites and sharing",
    order: 2,
    icon: (
      <UsersIcon className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
    ),
  },
  {
    id: "insights",
    name: "Insights",
    summary: "Reports and dashboards",
    order: 3,
    icon: (
      <BarChart3Icon className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
    ),
  },
  {
    id: "automation",
    name: "Automation",
    summary: "Rules and admin tooling",
    order: 4,
    icon: (
      <ZapIcon className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
    ),
  },
]

function person(id: ReportPerson["id"]) {
  const match = PEOPLE.find((item) => item.id === id)

  if (!match) {
    throw new Error(`Unknown feature owner: ${id}`)
  }

  return match
}

export const FEATURE_UNITS: FeatureUnit[] = [
  {
    id: "adp-template-gallery",
    name: "Template gallery",
    code: "FEA-118",
    eventName: "template_applied",
    areaId: "onboarding",
    owner: person("mira-stone"),
    cohort: "Growth",
    status: "Growing",
    segment: "trial-workspaces",
    events: 412000,
    momentum: 118,
    activeAt: "2026-07-13",
    activeLabel: "Jul 13",
  },
  {
    id: "adp-guided-setup",
    name: "Guided setup",
    code: "FEA-126",
    eventName: "setup_completed",
    areaId: "onboarding",
    owner: person("theo-park"),
    cohort: "Trial",
    status: "Growing",
    segment: "trial-workspaces",
    events: 156000,
    momentum: 121,
    activeAt: "2026-07-12",
    activeLabel: "Jul 12",
  },
  {
    id: "adp-bulk-invite-import",
    name: "Bulk invite import",
    code: "FEA-123",
    eventName: "invite_imported",
    areaId: "onboarding",
    owner: person("iris-vale"),
    cohort: "Growth",
    status: "Steady",
    segment: "trial-workspaces",
    events: 92000,
    momentum: 104,
    activeAt: "2026-07-10",
    activeLabel: "Jul 10",
  },
  {
    id: "adp-checklist-nudge",
    name: "Checklist nudge",
    code: "FEA-124",
    eventName: "checklist_nudge_seen",
    areaId: "onboarding",
    owner: person("leo-grant"),
    cohort: "Trial",
    status: "At Risk",
    segment: "trial-workspaces",
    events: 64000,
    momentum: 92,
    activeAt: "2026-07-08",
    activeLabel: "Jul 8",
  },
  {
    id: "adp-team-invite-flow",
    name: "Team invite flow",
    code: "FEA-119",
    eventName: "invite_sent",
    areaId: "collaboration",
    owner: person("leo-grant"),
    cohort: "Scale",
    status: "Growing",
    segment: "invite-teams",
    events: 286000,
    momentum: 124,
    activeAt: "2026-07-13",
    activeLabel: "Jul 13",
  },
  {
    id: "adp-shared-workspace",
    name: "Shared workspace",
    code: "FEA-127",
    eventName: "workspace_shared",
    areaId: "collaboration",
    owner: person("nora-vale"),
    cohort: "Growth",
    status: "Growing",
    segment: "invite-teams",
    events: 178000,
    momentum: 116,
    activeAt: "2026-07-11",
    activeLabel: "Jul 11",
  },
  {
    id: "adp-report-sharing",
    name: "Report sharing",
    code: "FEA-122",
    eventName: "report_viewed",
    areaId: "collaboration",
    owner: person("sana-qureshi"),
    cohort: "Growth",
    status: "Steady",
    segment: "invite-teams",
    events: 124000,
    momentum: 108,
    activeAt: "2026-07-09",
    activeLabel: "Jul 9",
  },
  {
    id: "adp-saved-report",
    name: "Saved report",
    code: "FEA-120",
    eventName: "dashboard_exported",
    areaId: "insights",
    owner: person("nora-vale"),
    cohort: "Scale",
    status: "Growing",
    segment: "expansion-accounts",
    events: 198000,
    momentum: 115,
    activeAt: "2026-07-12",
    activeLabel: "Jul 12",
  },
  {
    id: "adp-scheduled-digest",
    name: "Scheduled digest",
    code: "FEA-128",
    eventName: "digest_sent",
    areaId: "insights",
    owner: person("sana-qureshi"),
    cohort: "Growth",
    status: "Steady",
    segment: "expansion-accounts",
    events: 88000,
    momentum: 101,
    activeAt: "2026-07-07",
    activeLabel: "Jul 7",
  },
  {
    id: "adp-automation-rule",
    name: "Automation rule",
    code: "FEA-121",
    eventName: "automation_rule_saved",
    areaId: "automation",
    owner: person("theo-park"),
    cohort: "Scale",
    status: "Steady",
    segment: "expansion-accounts",
    events: 146000,
    momentum: 105,
    activeAt: "2026-07-11",
    activeLabel: "Jul 11",
  },
  {
    id: "adp-admin-replay",
    name: "Admin replay",
    code: "FEA-125",
    eventName: "admin_replay_opened",
    areaId: "automation",
    owner: person("iris-vale"),
    cohort: "Trial",
    status: "At Risk",
    segment: "dormant-admins",
    events: 12000,
    momentum: 88,
    activeAt: "2026-07-06",
    activeLabel: "Jul 6",
  },
]

// ── Formatting + aggregate helpers (raw values stay in data, formatting here) ──

/** Compact event volume for cells and chips: 412_000 -> "412K", 1_756_000 -> "1.76M". */
export function formatEventCount(value: number) {
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2)}M`
  }
  if (Math.abs(value) >= 1_000) {
    return `${Math.round(value / 1_000)}K`
  }
  return `${value}`
}

export function sumEvents(features: FeatureUnit[]) {
  return features.reduce((total, feature) => total + feature.events, 0)
}

/** Event-weighted momentum so high-volume features move the group average. */
export function weightedMomentum(features: FeatureUnit[]) {
  const totalEvents = sumEvents(features)
  if (totalEvents === 0) return 0
  const weighted = features.reduce(
    (total, feature) => total + feature.events * feature.momentum,
    0
  )
  return Math.round(weighted / totalEvents)
}

/** Most recent activity in the group (ISO strings sort lexicographically). */
export function latestActive(features: FeatureUnit[]) {
  return features.reduce<FeatureUnit | null>((latest, feature) => {
    if (!latest || feature.activeAt > latest.activeAt) return feature
    return latest
  }, null)
}

export function getFeatureSearchBlob(feature: FeatureUnit) {
  return [
    feature.name,
    feature.code,
    feature.eventName,
    feature.owner.name,
    feature.cohort,
    feature.status,
    SEGMENT_LABELS[feature.segment],
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
}