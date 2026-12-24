/**
 * Every fact the growth map renders: initiatives and the metrics they move,
 * three periods of values per metric, and the correlation each link carries.
 */
import type { BadgeProps } from "@/components/reui/badge"
import type { Edge, Node } from "@xyflow/react"
import {
  ActivityIcon,
  CheckIcon,
  FlagIcon,
  KanbanIcon,
  ListTodoIcon,
  RocketIcon,
  SparklesIcon,
  TargetIcon,
} from "lucide-react"

import { GithubDark } from "@/components/ui/svgs/githubDark"
import { GithubLight } from "@/components/ui/svgs/githubLight"
import { Stripe } from "@/components/ui/svgs/stripe"

// customize: the map's identity. The id is what a run of it is filed under.
/** Typed toast icons, so feedback carries semantic colour and not only text. */
export const TOAST_SUCCESS_ICON = (
  <CheckIcon className="size-4 text-success" aria-hidden="true" />
)

export const MAP = {
  name: "供应关系 · 盘条 H08A",
  id: "sup_7c2e91",
  section: "采购分析",
  /** The one person accountable for the number the whole map points at. */
  owner: {
    name: "采购中心",
    initials: "采",
    avatar: "",
  },
}

// Mirrors the CanvasToolbar keydown handler and the canvas deleteKeyCode;
// "mod" and "shift" print the platform's own glyph.
export const SHORTCUTS: { label: string; keys: string[] }[] = [
  { label: "选择", keys: ["V"] },
  { label: "平移", keys: ["H"] },
  { label: "放大", keys: ["+"] },
  { label: "缩小", keys: ["-"] },
  { label: "适配画布", keys: ["shift", "1"] },
  { label: "实际大小", keys: ["shift", "0"] },
  { label: "删除卡片", keys: ["Backspace"] },
]

/** One column of every metric card; the header toggle picks the live one. */
export const PERIODS = ["7d", "6w", "12m"] as const
export type Period = (typeof PERIODS)[number]

export const PERIOD_LABEL: Record<Period, string> = {
  "7d": "近 3 个月",
  "6w": "近 6 个月",
  "12m": "近 12 个月",
}

export const PERIOD_SHORT: Record<Period, string> = {
  "7d": "近 3 月",
  "6w": "近 6 月",
  "12m": "近 12 月",
}

// ───────────────────────── initiatives ─────────────────────────

export const INITIATIVE_STATUSES = [
  "backlog",
  "todo",
  "in_progress",
  "blocked",
  "done",
] as const
export type InitiativeStatus = (typeof INITIATIVE_STATUSES)[number]

export const STATUS_LABEL: Record<InitiativeStatus, string> = {
  backlog: "未开始",
  todo: "待启动",
  in_progress: "进行中",
  blocked: "受阻",
  done: "已完成",
}

// One tinted chip per status; a neutral takes the identifier tint.
export const STATUS_CHIP: Record<InitiativeStatus, BadgeProps["variant"]> = {
  backlog: "outline",
  todo: "primary-light",
  in_progress: "info-light",
  blocked: "destructive-light",
  done: "success-light",
}

/**
 * Work wears one mark on the canvas whatever tracks it, so all four kinds
 * read as the same object; the tracker is named in the card's second line.
 */
export const INITIATIVE_MARK = <ListTodoIcon aria-hidden="true" />

/** What work is called on the canvas, where a metric names its role. */
export const INITIATIVE_LABEL = "供应保障"

/** Where an initiative is tracked; a named tool wears its own mark. */
export const SOURCES = ["github", "growth", "lifecycle", "merch"] as const
export type SourceKey = (typeof SOURCES)[number]

export const SOURCE_LABEL: Record<SourceKey, string> = {
  github: "长期协议",
  growth: "产能锁定",
  lifecycle: "准入认证",
  merch: "备选评估",
}

export const SOURCE_MARK: Record<SourceKey, React.ReactNode> = {
  github: (
    <>
      <GithubLight className="dark:hidden" />
      <GithubDark className="hidden dark:block" />
    </>
  ),
  growth: <RocketIcon aria-hidden="true" />,
  lifecycle: <SparklesIcon aria-hidden="true" />,
  merch: <KanbanIcon aria-hidden="true" />,
}

export type InitiativeData = {
  title: string
  source: SourceKey
  issues: number
  /** 0 to 100, what the tracker reports as closed. */
  done: number
  status: InitiativeStatus
}

export type InitiativeNodeType = Node<InitiativeData, "initiative">

// ───────────────────────── metrics ─────────────────────────

export const ROLES = ["input", "north_star", "kpi"] as const
export type MetricRole = (typeof ROLES)[number]

export const ROLE_LABEL: Record<MetricRole, string> = {
  input: "构成项",
  north_star: "当前节点",
  kpi: "汇总指标",
}

export const ROLE_CHIP: Record<MetricRole, BadgeProps["variant"]> = {
  input: "primary-light",
  north_star: "warning-light",
  kpi: "info-light",
}

/** The mark a metric wears where an initiative wears its tracker's. */
export const ROLE_MARK: Record<MetricRole, React.ReactNode> = {
  input: <ActivityIcon aria-hidden="true" />,
  north_star: <TargetIcon aria-hidden="true" />,
  kpi: <FlagIcon aria-hidden="true" />,
}

export const AGGREGATIONS = ["sum", "average"] as const
export type Aggregation = (typeof AGGREGATIONS)[number]

export const AGGREGATION_LABEL: Record<Aggregation, string> = {
  sum: "汇总",
  average: "均值",
}

export const UNITS = ["percent", "currency", "count"] as const
export type Unit = (typeof UNITS)[number]

export const UNIT_LABEL: Record<Unit, string> = {
  percent: "百分比",
  currency: "金额",
  count: "数量",
}

/** Raw numbers; the view formats them for the unit and the room it has. */
export type MetricValue = { value: number; delta: number }

/** Which way a metric should move, so a falling discount can read as good. */
export const DIRECTIONS = ["up", "down"] as const
export type Direction = (typeof DIRECTIONS)[number]

export const DIRECTION_LABEL: Record<Direction, string> = {
  up: "越高越好",
  down: "越低越好",
}

/** Whether a change is welcome, given the way the metric should move. */
export function isGood(direction: Direction, delta: number): boolean {
  return direction === "down" ? delta < 0 : delta > 0
}

export type MetricData = {
  title: string
  role: MetricRole
  aggregation: Aggregation
  unit: Unit
  direction: Direction
  values: Record<Period, MetricValue>
  /** A target, and how far along the metric is toward it. */
  goal?: { label: string; progress: number }
  /** A revenue metric read from the payment processor wears its mark. */
  fromStripe?: boolean
  /** Supply map: the card expands/collapses its children in place. */
  expandable?: boolean
  expanded?: boolean
}

export type MetricNodeType = Node<MetricData, "metric">

export type MapNodeType = InitiativeNodeType | MetricNodeType

export type MapEdgeData = {
  /** Pearson r between the two metrics, absent on an initiative's link. */
  correlation?: number
  /**
   * Supply map wiring lanes: `root-gap` crosses between the category columns,
   * `left-rail` runs above the cards for left-category branches, and `col-gap`
   * steps through the gap between adjacent columns.
   */
  lane?: "root-gap" | "left-rail" | "col-gap"
}

export type MapEdgeType = Edge<MapEdgeData, "drives" | "moves">

/** The revenue mark, drawn on the KPIs the processor reports. */
export const STRIPE_MARK = <Stripe />

// ───────────────────────── formatting ─────────────────────────

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
})
const grouped = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })

/** A value in the unit's own shape, compact once it stops fitting a card. */
export function formatValue(unit: Unit, value: number): string {
  if (unit === "percent") return `${value.toFixed(1)}%`
  if (unit === "currency") {
    if (value >= 100_000_000) return `¥${(value / 100_000_000).toFixed(2)}亿`
    return value >= 10_000
      ? `¥${grouped.format(value / 10_000)}万`
      : `¥${grouped.format(value)}`
  }

  return value >= 100_000 ? compact.format(value) : grouped.format(value)
}

/** A change as a signed percent; the sign is the whole point. */
export function formatDelta(delta: number): string {
  const sign = delta > 0 ? "+" : delta < 0 ? "-" : ""

  return `${sign}${Math.abs(delta).toFixed(1)}%`
}

/** A share on a link, as a percent with one decimal. */
export function formatCorrelation(r: number): string {
  return `${r < 0 ? "-" : ""}${(Math.abs(r) * 100).toFixed(1)}%`
}
