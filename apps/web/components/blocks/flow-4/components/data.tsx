/**
 * Every fact the growth map renders: initiatives and the metrics they move,
 * three periods of values per metric, and the correlation each link carries.
 */
import type { BadgeProps } from "@/components/reui/badge"
import type { Edge, Node } from "@xyflow/react"

import { GithubDark } from "@/components/ui/svgs/githubDark"
import { GithubLight } from "@/components/ui/svgs/githubLight"
import { Stripe } from "@/components/ui/svgs/stripe"
import { IconPlaceholder } from "./icon-placeholder"

// customize: the map's identity. The id is what a run of it is filed under.
/** Typed toast icons, so feedback carries semantic colour and not only text. */
export const TOAST_SUCCESS_ICON = (
  <IconPlaceholder
    lucide="CheckIcon"
    tabler="IconCheck"
    hugeicons="Tick02Icon"
    phosphor="CheckIcon"
    remixicon="RiCheckLine"
    className="text-success size-4"
    aria-hidden="true"
  />
)

export const MAP = {
  name: "供应星图 · 盘条 H08A",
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
  { label: "Select", keys: ["V"] },
  { label: "Pan", keys: ["H"] },
  { label: "Zoom in", keys: ["+"] },
  { label: "Zoom out", keys: ["-"] },
  { label: "Zoom to fit", keys: ["shift", "1"] },
  { label: "Actual size", keys: ["shift", "0"] },
  { label: "Delete card", keys: ["Backspace"] },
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
export const INITIATIVE_MARK = (
  <IconPlaceholder
    lucide="ListTodoIcon"
    tabler="IconChecklist"
    hugeicons="CheckListIcon"
    phosphor="ListChecksIcon"
    remixicon="RiTodoLine"
    aria-hidden="true"
  />
)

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
  growth: (
    <IconPlaceholder
      lucide="RocketIcon"
      tabler="IconRocket"
      hugeicons="RocketIcon"
      phosphor="RocketIcon"
      remixicon="RiRocketLine"
      aria-hidden="true"
    />
  ),
  lifecycle: (
    <IconPlaceholder
      lucide="SparklesIcon"
      tabler="IconSparkles"
      hugeicons="SparklesIcon"
      phosphor="SparkleIcon"
      remixicon="RiSparklingLine"
      aria-hidden="true"
    />
  ),
  merch: (
    <IconPlaceholder
      lucide="KanbanIcon"
      tabler="IconLayoutKanban"
      hugeicons="DashboardSquare02Icon"
      phosphor="KanbanIcon"
      remixicon="RiKanbanView"
      aria-hidden="true"
    />
  ),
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
  input: (
    <IconPlaceholder
      lucide="ActivityIcon"
      tabler="IconActivity"
      hugeicons="Pulse01Icon"
      phosphor="ActivityIcon"
      remixicon="RiPulseLine"
      aria-hidden="true"
    />
  ),
  north_star: (
    <IconPlaceholder
      lucide="TargetIcon"
      tabler="IconTarget"
      hugeicons="Target01Icon"
      phosphor="TargetIcon"
      remixicon="RiFocus3Line"
      aria-hidden="true"
    />
  ),
  kpi: (
    <IconPlaceholder
      lucide="FlagIcon"
      tabler="IconFlag"
      hugeicons="Flag03Icon"
      phosphor="FlagIcon"
      remixicon="RiFlagLine"
      aria-hidden="true"
    />
  ),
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
}

export type MetricNodeType = Node<MetricData, "metric">

export type MapNodeType = InitiativeNodeType | MetricNodeType

export type MapEdgeData = {
  /** Pearson r between the two metrics, absent on an initiative's link. */
  correlation?: number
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

// ───────────────────────── the seeded map ─────────────────────────

const COLUMN = [0, 352, 704, 1056]

function initiative(
  id: string,
  y: number,
  data: InitiativeData
): InitiativeNodeType {
  return { id, type: "initiative", position: { x: COLUMN[0], y }, data }
}

function metric(
  id: string,
  x: number,
  y: number,
  data: MetricData
): MetricNodeType {
  // The star is what the map is about, so it leaves only by promotion.
  const deletable = data.role !== "north_star"

  return { id, type: "metric", position: { x, y }, deletable, data }
}

const v = (value: number, delta: number): MetricValue => ({ value, delta })

export const INITIAL_NODES: MapNodeType[] = [
  initiative("init_supply_lock", 0, {
    title: "川威钢铁年度锁量",
    source: "github",
    issues: 3,
    done: 62,
    status: "in_progress",
  }),
  initiative("init_pangang_capacity", 170, {
    title: "攀钢二期产能锁定",
    source: "growth",
    issues: 2,
    done: 40,
    status: "todo",
  }),
  initiative("init_desheng_audit", 340, {
    title: "德胜备选供方认证",
    source: "lifecycle",
    issues: 4,
    done: 0,
    status: "blocked",
  }),
  metric("m_chuanwei", COLUMN[1], 0, {
    title: "川威钢铁",
    role: "input",
    aggregation: "average",
    unit: "percent",
    direction: "up",
    values: { "7d": v(27.8, 0.5), "6w": v(28.0, 0.8), "12m": v(28.4, 1.2) },
  }),
  metric("m_pangang", COLUMN[1], 170, {
    title: "攀钢集团",
    role: "input",
    aggregation: "average",
    unit: "percent",
    direction: "up",
    values: { "7d": v(21.0, -0.3), "6w": v(21.3, 0.1), "12m": v(21.6, 0.4) },
  }),
  metric("m_desheng", COLUMN[1], 340, {
    title: "德胜钒钛",
    role: "input",
    aggregation: "average",
    unit: "percent",
    direction: "up",
    values: { "7d": v(13.6, 0.2), "6w": v(13.8, 0.3), "12m": v(14.0, 0.5) },
  }),
  metric("m_h08a", COLUMN[2], 170, {
    title: "盘条 H08A",
    role: "north_star",
    aggregation: "sum",
    unit: "currency",
    direction: "up",
    values: {
      "7d": v(7420000, 0.8),
      "6w": v(43800000, 1.5),
      "12m": v(86420000, 4.2),
    },
  }),
  metric("k_cr3", COLUMN[3], 85, {
    title: "前三集中度 CR3",
    role: "kpi",
    aggregation: "average",
    unit: "percent",
    direction: "down",
    values: { "7d": v(62.8, 1.1), "6w": v(63.4, 2.0), "12m": v(64.0, 3.2) },
  }),
  metric("k_suppliers", COLUMN[3], 255, {
    title: "供货供应商",
    role: "kpi",
    aggregation: "sum",
    unit: "count",
    direction: "up",
    values: { "7d": v(13, 8.3), "6w": v(14, 16.7), "12m": v(14, 16.7) },
  }),
]

function drives(source: string, target: string): MapEdgeType {
  return { id: `${source}->${target}`, source, target, type: "drives" }
}

function moves(
  source: string,
  target: string,
  correlation: number
): MapEdgeType {
  return {
    id: `${source}->${target}`,
    source,
    target,
    type: "moves",
    data: { correlation },
  }
}

export const INITIAL_EDGES: MapEdgeType[] = [
  drives("init_supply_lock", "m_chuanwei"),
  drives("init_pangang_capacity", "m_pangang"),
  drives("init_desheng_audit", "m_desheng"),
  moves("m_chuanwei", "m_h08a", 0.284),
  moves("m_pangang", "m_h08a", 0.216),
  moves("m_desheng", "m_h08a", 0.14),
  moves("m_h08a", "k_cr3", 0.64),
  moves("m_h08a", "k_suppliers", 0.86),
]

/** The one metric everything is measured against. */
export const NORTH_STAR_ID = "m_h08a"

// ───────────────────────── factories ─────────────────────────

const EMPTY_VALUES: Record<Period, MetricValue> = {
  "7d": v(0, 0),
  "6w": v(0, 0),
  "12m": v(0, 0),
}

/** A metric added from the header, before anyone has filled it in. */
export function createMetricNode(
  id: string,
  position: { x: number; y: number },
  role: MetricRole
): MetricNodeType {
  return {
    id,
    type: "metric",
    position,
    data: {
      title: role === "kpi" ? "new_kpi" : "new_metric",
      role,
      aggregation: "sum",
      unit: "count",
      direction: "up",
      values: EMPTY_VALUES,
    },
  }
}

/** An initiative added from the header, filed with the team by default. */
export function createInitiativeNode(
  id: string,
  position: { x: number; y: number }
): InitiativeNodeType {
  return {
    id,
    type: "initiative",
    position,
    data: {
      title: "new_initiative",
      source: "growth",
      issues: 0,
      done: 0,
      status: "backlog",
    },
  }
}