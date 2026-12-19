import { type ReactNode } from "react"
import { type BadgeProps } from "@/components/reui/badge"
import { BotIcon, PackageIcon, TriangleAlertIcon, TruckIcon } from "lucide-react"

import { type ChartConfig } from "@/components/ui/chart"

export type FulfillmentStatus = "On Time" | "At Risk" | "Delayed" | "Blocked"
export type AutomationLevel = "Autopilot" | "Copilot" | "Manual"

export interface TeamMember {
  name: string
  initials: string
  avatar: string
  role: string
}

export interface FulfillmentException {
  id: string
  reference: string
  customer: string
  email: string
  avatar: string
  initials: string
  lane: string
  facility: string
  stage: string
  promise: string
  slaMinutes: number
  automation: AutomationLevel
  owner: string
  units: number
  value: number
  risk: string
  status: FulfillmentStatus
}

export const STATUS_ORDER: FulfillmentStatus[] = [
  "On Time",
  "At Risk",
  "Delayed",
  "Blocked",
]

/** 枚举值保持英文做 key，界面显示走这里。 */
export const STATUS_LABEL: Record<FulfillmentStatus, string> = {
  "On Time": "按时",
  "At Risk": "有风险",
  Delayed: "延迟",
  Blocked: "受阻",
}

export const AUTOMATION_LABEL: Record<AutomationLevel, string> = {
  Autopilot: "自动",
  Copilot: "辅助",
  Manual: "人工",
}

export const STATUS_BADGE_VARIANT: Record<
  FulfillmentStatus,
  BadgeProps["variant"]
> = {
  "On Time": "success-outline",
  "At Risk": "warning-outline",
  Delayed: "info-outline",
  Blocked: "destructive-outline",
}

export const AUTOMATION_BADGE_VARIANT: Record<
  AutomationLevel,
  BadgeProps["variant"]
> = {
  Autopilot: "success-light",
  Copilot: "info-light",
  Manual: "warning-light",
}

export const NAV_MEMBERS: TeamMember[] = [
  {
    name: "王敏",
    initials: "MS",
    avatar:
      "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=96&h=96&dpr=2&q=80",
    role: "采购负责人",
  },
  {
    name: "李昂",
    initials: "LM",
    avatar:
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=96&h=96&dpr=2&q=80",
    role: "自动化负责人",
  },
  {
    name: "陈诺",
    initials: "NA",
    avatar:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=96&h=96&dpr=2&q=80",
    role: "额度计划员",
  },
]

export const TEAM_MEMBERS = NAV_MEMBERS.map((member) => ({
  src: member.avatar,
  initials: member.initials,
  name: "member.name",
}))

export type ReportDateRange = {
  from: Date
  to: Date
}

// customize: the demo's fixed today and the earliest day the picker allows.
export const REPORT_MAX_DATE = new Date(2026, 5, 10)
export const REPORT_MIN_DATE = new Date(2025, 0, 1)
export const DEFAULT_REPORT_RANGE: ReportDateRange = {
  from: new Date(2026, 4, 12),
  to: REPORT_MAX_DATE,
}

export interface FulfillmentDay {
  date: Date
  readyOrders: number
  sameDayOrders: number
  sameDayOnTime: number
  exceptions: number
  autoResolved: number
  blockedSkus: number
}

const DAY_MS = 86_400_000
const SERIES_START = new Date(2023, 0, 1)
const WEEKDAY_LOAD = [0.64, 1.08, 1.05, 1.02, 1.03, 1.1, 0.8]

function getDayIndex(date: Date) {
  return Math.round((date.getTime() - SERIES_START.getTime()) / DAY_MS)
}

const AUTOPILOT_ROLLOUT_START = getDayIndex(new Date(2026, 3, 20))

function buildFulfillmentDay(index: number): FulfillmentDay {
  const date = new Date(2023, 0, 1 + index)
  const rollout = Math.min(
    Math.max((index - AUTOPILOT_ROLLOUT_START) / 45, 0),
    1
  )
  const load =
    (1 + index * 0.0006 + 0.05 * rollout) *
    WEEKDAY_LOAD[date.getDay()] *
    (1 + 0.05 * Math.sin(index * 0.9) + 0.04 * Math.sin(index * 0.23))
  const readyOrders = Math.round(366 * load)
  const sameDayOrders = Math.round(readyOrders * 0.42)
  const slaRate =
    0.91 + index * 0.000022 + 0.012 * rollout + 0.008 * Math.sin(index * 0.37)
  const exceptions = Math.round(readyOrders * 0.12)
  const autoRate =
    0.4 + index * 0.0002 + 0.07 * rollout + 0.012 * Math.sin(index * 0.5)

  return {
    date,
    readyOrders,
    sameDayOrders,
    sameDayOnTime: Math.round(sameDayOrders * Math.min(slaRate, 0.985)),
    exceptions,
    autoResolved: Math.round(exceptions * autoRate),
    blockedSkus: Math.round(
      44 -
        12 * rollout +
        7 * Math.sin(index * 0.21) +
        4 * Math.sin(index * 0.067)
    ),
  }
}

// customize: your daily rollup rows, one per day from SERIES_START to REPORT_MAX_DATE.
export const FULFILLMENT_DAYS: FulfillmentDay[] = Array.from(
  { length: getDayIndex(REPORT_MAX_DATE) + 1 },
  (_, index) => buildFulfillmentDay(index)
)

export interface FulfillmentTotals {
  readyOrders: number
  sameDayOrders: number
  sameDayOnTime: number
  exceptions: number
  autoResolved: number
  blockedSkus: number
}

function sumFulfillmentDays(startIndex: number, endIndex: number) {
  const totals: FulfillmentTotals = {
    readyOrders: 0,
    sameDayOrders: 0,
    sameDayOnTime: 0,
    exceptions: 0,
    autoResolved: 0,
    blockedSkus: 0,
  }
  const start = Math.max(startIndex, 0)
  const end = Math.min(endIndex, FULFILLMENT_DAYS.length - 1)

  for (let index = start; index <= end; index += 1) {
    const day = FULFILLMENT_DAYS[index]
    totals.readyOrders += day.readyOrders
    totals.sameDayOrders += day.sameDayOrders
    totals.sameDayOnTime += day.sameDayOnTime
    totals.exceptions += day.exceptions
    totals.autoResolved += day.autoResolved
  }

  // Blocked SKUs is a stock level, so a window reports its closing day.
  totals.blockedSkus = end >= 0 ? FULFILLMENT_DAYS[end].blockedSkus : 0

  return totals
}

// Totals for the range plus the equal-length window right before it.
export function summarizeFulfillment(range: ReportDateRange) {
  const startIndex = getDayIndex(range.from)
  const endIndex = getDayIndex(range.to)
  const length = endIndex - startIndex + 1

  return {
    current: sumFulfillmentDays(startIndex, endIndex),
    previous: sumFulfillmentDays(startIndex - length, startIndex - 1),
  }
}

export type FulfillmentMetricKey = "ready" | "sla" | "blocked" | "autopilot"

export interface FulfillmentCard {
  key: FulfillmentMetricKey
  typeLabel: string
  title: string
  metricLabel: string
  icon: ReactNode
  iconBg: string
}

export const FULFILLMENT_CARDS: FulfillmentCard[] = [
  {
    key: "ready",
    typeLabel: "采购",
    title: "采购单就绪",
    metricLabel: "就绪单量",
    iconBg: "bg-neutral-950",
    icon: (
      <PackageIcon
        aria-hidden="true"
      />
    ),
  },
  {
    key: "sla",
    typeLabel: "承诺",
    title: "当日到货",
    metricLabel: "服务水平",
    iconBg: "bg-indigo-600",
    icon: (
      <TruckIcon
        aria-hidden="true"
      />
    ),
  },
  {
    key: "blocked",
    typeLabel: "库存",
    title: "库存风险",
    metricLabel: "冻结物料",
    iconBg: "bg-amber-400",
    icon: (
      <TriangleAlertIcon
        aria-hidden="true"
      />
    ),
  },
  {
    key: "autopilot",
    typeLabel: "策略",
    title: "智能自动",
    metricLabel: "自动处理",
    iconBg: "bg-cyan-600",
    icon: (
      <BotIcon
        aria-hidden="true"
      />
    ),
  },
]

export type AllocationPeriod = {
  value: "week" | "month" | "year"
  label: string
  allocation: string
  delta: string
  comparison: string
  exposure: string
  filledSegments: number
}

export type AllocationMember = {
  name: string
  initials: string
  avatar?: string
}

export const SEGMENT_COUNT = 56
export const allocationMemberCount = 6

export const allocationPeriods: AllocationPeriod[] = [
  {
    value: "week",
    label: "本周",
    allocation: "86%",
    delta: "+5.8%",
    comparison: "较人力计划",
    exposure: "3,840 单",
    filledSegments: 48,
  },
  {
    value: "month",
    label: "本月",
    allocation: "79%",
    delta: "+2.4%",
    comparison: "较上月",
    exposure: "18 条优先渠道",
    filledSegments: 44,
  },
  {
    value: "year",
    label: "本年",
    allocation: "74%",
    delta: "+9.2%",
    comparison: "自动化提升",
    exposure: "6 个仓库",
    filledSegments: 41,
  },
]

export const allocationMembers: AllocationMember[] = TEAM_MEMBERS.map(
  (member) => ({
    name: "member.name",
    initials: member.initials,
    avatar: member.src,
  })
)

export type ActivityTone = "success" | "info" | "warning"

export interface ShiftActivity {
  id: string
  title: string
  time: string
  status: string
  tone: ActivityTone
}

export type ShiftRange = "today" | "week" | "month"
export type ShiftMetricKey = "ordersCleared" | "slaRecovery" | "riskExposure"

export interface ShiftMetric {
  key: ShiftMetricKey
  label: string
  unit: "count" | "percent" | "currency"
  higherIsBetter: boolean
}

export const SHIFT_METRICS: ShiftMetric[] = [
  {
    key: "ordersCleared",
    label: "完成订单",
    unit: "count",
    higherIsBetter: true,
  },
  {
    key: "slaRecovery",
    label: "时效恢复",
    unit: "percent",
    higherIsBetter: true,
  },
  {
    key: "riskExposure",
    label: "风险敞口",
    unit: "currency",
    higherIsBetter: false,
  },
]

export interface ShiftSnapshot {
  value: ShiftRange
  label: string
  reportName: string
  cadence: string
  window: ReportDateRange
  current: Record<ShiftMetricKey, number>
  previous: Record<ShiftMetricKey, number>
  activity: ShiftActivity[]
}

export type InflowFundKey = "autopilot" | "copilot" | "manual" | "reserve"

export interface InflowFund {
  key: Exclude<InflowFundKey, "reserve">
  name: string
  amount: string
  share: number
  color: string
  fill: string
}

export interface InflowPeriod {
  value: "week" | "month" | "year"
  label: string
  total: string
  headline: string
  description: string
  delta: string
  funds: InflowFund[]
}

const inflowAutopilotColor = "oklch(0.62 0.19 149)"
const inflowCopilotColor = "oklch(0.58 0.18 257)"
const inflowManualColor = "oklch(0.72 0.16 78)"

export const inflowChartConfig = {
  flow: {
    label: "流转",
  },
  autopilot: {
    label: "自动",
    color: inflowAutopilotColor,
  },
  copilot: {
    label: "辅助",
    color: inflowCopilotColor,
  },
  manual: {
    label: "人工",
    color: inflowManualColor,
  },
  reserve: {
    label: "预留",
    color: "oklch(0.7 0.04 260)",
  },
} satisfies ChartConfig

export const inflowPeriods: InflowPeriod[] = [
  {
    value: "week",
    label: "本周",
    total: "18.4k",
    headline: "异常流转",
    description: "进入决策环节的订单",
    delta: "+6.2%",
    funds: [
      {
        key: "autopilot",
        name: "自动",
        amount: "9.1k",
        share: 49.5,
        color: inflowAutopilotColor,
        fill: "var(--color-autopilot)",
      },
      {
        key: "copilot",
        name: "辅助",
        amount: "5.2k",
        share: 28.3,
        color: inflowCopilotColor,
        fill: "var(--color-copilot)",
      },
      {
        key: "manual",
        name: "人工",
        amount: "2.8k",
        share: 15.2,
        color: inflowManualColor,
        fill: "var(--color-manual)",
      },
    ],
  },
  {
    value: "month",
    label: "本月",
    total: "76.8k",
    headline: "已处理流转",
    description: "本月已完成的决策",
    delta: "+14.8%",
    funds: [
      {
        key: "autopilot",
        name: "自动",
        amount: "41.6k",
        share: 54.2,
        color: inflowAutopilotColor,
        fill: "var(--color-autopilot)",
      },
      {
        key: "copilot",
        name: "辅助",
        amount: "20.3k",
        share: 26.4,
        color: inflowCopilotColor,
        fill: "var(--color-copilot)",
      },
      {
        key: "manual",
        name: "人工",
        amount: "9.8k",
        share: 12.8,
        color: inflowManualColor,
        fill: "var(--color-manual)",
      },
    ],
  },
  {
    value: "year",
    label: "本年",
    total: "812k",
    headline: "全网流转",
    description: "六个仓库的决策量",
    delta: "+21.5%",
    funds: [
      {
        key: "autopilot",
        name: "自动",
        amount: "428k",
        share: 52.7,
        color: inflowAutopilotColor,
        fill: "var(--color-autopilot)",
      },
      {
        key: "copilot",
        name: "辅助",
        amount: "224k",
        share: 27.6,
        color: inflowCopilotColor,
        fill: "var(--color-copilot)",
      },
      {
        key: "manual",
        name: "人工",
        amount: "103k",
        share: 12.7,
        color: inflowManualColor,
        fill: "var(--color-manual)",
      },
    ],
  },
]

export const FULFILLMENT_ROWS: FulfillmentException[] = [
  {
    id: "row-1001",
    reference: "CG-2026-84721",
    customer: "宏远物资",
    email: "hy@corp.local",
    avatar:
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=96&h=96&dpr=2&q=80",
    initials: "AO",
    lane: "自贡 → 成都",
    facility: "ORD-2",
    stage: "承运招标",
    promise: "今日 18:00",
    slaMinutes: 42,
    automation: "Copilot",
    owner: "王敏",
    units: 480,
    value: 38240,
    risk: "午间截单后运力紧张",
    status: "At Risk",
  },
  {
    id: "row-1002",
    reference: "CG-2026-84734",
    customer: "田野工贸",
    email: "ty@corp.local",
    avatar:
      "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=96&h=96&dpr=2&q=80",
    initials: "FF",
    lane: "宜宾 → 重庆",
    facility: "DFW-1",
    stage: "拣货波次",
    promise: "今日 16:30",
    slaMinutes: 88,
    automation: "Autopilot",
    owner: "李昂",
    units: 310,
    value: 21480,
    risk: "波次已按装箱密度优化",
    status: "On Time",
  },
  {
    id: "row-1003",
    reference: "CG-2026-84755",
    customer: "明泰科技",
    email: "mt@corp.local",
    avatar:
      "https://images.unsplash.com/photo-1519345182560-3f2917c472ef?w=96&h=96&dpr=2&q=80",
    initials: "ML",
    lane: "内江 → 泸州",
    facility: "EWR-3",
    stage: "库存冻结",
    promise: "今日 15:15",
    slaMinutes: -24,
    automation: "Manual",
    owner: "陈诺",
    units: 126,
    value: 18760,
    risk: "批次追溯需人工放行",
    status: "Blocked",
  },
  {
    id: "row-1004",
    reference: "CG-2026-84763",
    customer: "北线实业",
    email: "bx@corp.local",
    avatar:
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=96&h=96&dpr=2&q=80",
    initials: "NS",
    lane: "攀枝花 → 昆明",
    facility: "LAX-4",
    stage: "包装",
    promise: "今日 19:45",
    slaMinutes: 114,
    automation: "Autopilot",
    owner: "李昂",
    units: 840,
    value: 52210,
    risk: "包装线超出计划负荷",
    status: "On Time",
  },
  {
    id: "row-1005",
    reference: "CG-2026-84801",
    customer: "城邦供应",
    email: "cb@corp.local",
    avatar:
      "https://images.unsplash.com/photo-1531427186611-ecfd6d936c79?w=96&h=96&dpr=2&q=80",
    initials: "UP",
    lane: "德阳 → 绵阳",
    facility: "ATL-2",
    stage: "冷链",
    promise: "今日 17:00",
    slaMinutes: 9,
    automation: "Copilot",
    owner: "王敏",
    units: 212,
    value: 30440,
    risk: "冷链交接待确认",
    status: "Delayed",
  },
  {
    id: "row-1006",
    reference: "CG-2026-84819",
    customer: "光华商贸",
    email: "gh@corp.local",
    avatar:
      "https://images.unsplash.com/photo-1489424731084-a5d8b219a5bb?w=96&h=96&dpr=2&q=80",
    initials: "GM",
    lane: "乐山 → 雅安",
    facility: "LAS-1",
    stage: "贴标",
    promise: "明日 09:20",
    slaMinutes: 312,
    automation: "Autopilot",
    owner: "陈诺",
    units: 94,
    value: 10920,
    risk: "当前无风险",
    status: "On Time",
  },
  {
    id: "row-1007",
    reference: "CG-2026-84827",
    customer: "岭峰供应链",
    email: "lf@corp.local",
    avatar:
      "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=96&h=96&dpr=2&q=80",
    initials: "RS",
    lane: "南充 → 达州",
    facility: "PDX-1",
    stage: "分批发运",
    promise: "今日 20:00",
    slaMinutes: 36,
    automation: "Copilot",
    owner: "王敏",
    units: 176,
    value: 14680,
    risk: "主节点缺 2 个物料",
    status: "At Risk",
  },
  {
    id: "row-1008",
    reference: "CG-2026-84842",
    customer: "绿屋材料",
    email: "lw@corp.local",
    avatar:
      "https://images.unsplash.com/photo-1544725176-7c40e5a71c5e?w=96&h=96&dpr=2&q=80",
    initials: "CV",
    lane: "遂宁 → 广安",
    facility: "BNA-2",
    stage: "月台排队",
    promise: "今日 14:30",
    slaMinutes: -51,
    automation: "Manual",
    owner: "陈诺",
    units: 265,
    value: 22750,
    risk: "出库月台受限",
    status: "Delayed",
  },
  {
    id: "row-1009",
    reference: "CG-2026-84864",
    customer: "信标循环",
    email: "xb@corp.local",
    avatar:
      "https://images.unsplash.com/photo-1552058544-f2b08422138a?w=96&h=96&dpr=2&q=80",
    initials: "BC",
    lane: "眉山 → 资阳",
    facility: "CMH-1",
    stage: "合规复核",
    promise: "明日 11:45",
    slaMinutes: 510,
    automation: "Manual",
    owner: "王敏",
    units: 58,
    value: 8920,
    risk: "付款复核阻塞放行",
    status: "Blocked",
  },
  {
    id: "row-1010",
    reference: "CG-2026-84888",
    customer: "星辉物资",
    email: "xh@corp.local",
    avatar:
      "https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=96&h=96&dpr=2&q=80",
    initials: "AG",
    lane: "广元 → 巴中",
    facility: "RNO-1",
    stage: "装车清单",
    promise: "今日 22:15",
    slaMinutes: 177,
    automation: "Autopilot",
    owner: "李昂",
    units: 390,
    value: 19340,
    risk: "装车清单待承运扫描",
    status: "On Time",
  },
]

// Today's exposure is the order value of every queue row that is not On Time.
const TODAY_RISK_EXPOSURE = FULFILLMENT_ROWS.reduce(
  (total, row) => (row.status === "On Time" ? total : total + row.value),
  0
)

export const SHIFT_SNAPSHOTS: Record<ShiftRange, ShiftSnapshot> = {
  today: {
    value: "today",
    label: "今日",
    reportName: "每日执行报告",
    cadence: "每天 18:00",
    window: { from: REPORT_MAX_DATE, to: REPORT_MAX_DATE },
    current: {
      ordersCleared: 495,
      slaRecovery: 91.3,
      riskExposure: TODAY_RISK_EXPOSURE,
    },
    previous: { ordersCleared: 468, slaRecovery: 89.1, riskExposure: 147_600 },
    activity: [
      {
        id: "wave-release",
        title: "优先批次已下达到 B 仓",
        time: "4 分钟前",
        status: "已清",
        tone: "success",
      },
      {
        id: "carrier-reprice",
        title: "6 区承运组合已重新定价",
        time: "12 分钟前",
        status: "复核",
        tone: "info",
      },
      {
        id: "inventory-hold",
        title: "库存冻结已隔离 3 个物料",
        time: "23 分钟前",
        status: "关注",
        tone: "warning",
      },
    ],
  },
  week: {
    value: "week",
    label: "本周",
    reportName: "每周执行报告",
    cadence: "每周一 07:00",
    window: { from: new Date(2026, 5, 4), to: REPORT_MAX_DATE },
    current: { ordersCleared: 4_150, slaRecovery: 89.6, riskExposure: 846_200 },
    previous: {
      ordersCleared: 4_012,
      slaRecovery: 88.4,
      riskExposure: 819_900,
    },
    activity: [
      {
        id: "dock-b-waves",
        title: "B 仓波次调整使排队缩短 18 分钟",
        time: "6月9日",
        status: "已清",
        tone: "success",
      },
      {
        id: "atl-reefer",
        title: "ATL-2 冷链交接两次延迟",
        time: "6月7日",
        status: "关注",
        tone: "warning",
      },
      {
        id: "zone-6-regional",
        title: "6 区改用区域承运商",
        time: "6月5日",
        status: "复核",
        tone: "info",
      },
    ],
  },
  month: {
    value: "month",
    label: "本月",
    reportName: "每月执行报告",
    cadence: "每月 1 日 07:00",
    window: DEFAULT_REPORT_RANGE,
    current: {
      ordersCleared: 18_561,
      slaRecovery: 88.2,
      riskExposure: 3_518_400,
    },
    previous: {
      ordersCleared: 17_640,
      slaRecovery: 88.9,
      riskExposure: 3_746_100,
    },
    activity: [
      {
        id: "autopilot-rollout",
        title: "自动处理已覆盖 4 个仓库",
        time: "5月30日",
        status: "已清",
        tone: "success",
      },
      {
        id: "carrier-rebid",
        title: "5 至 7 区承运招标已开启",
        time: "5月22日",
        status: "复核",
        tone: "info",
      },
      {
        id: "june-labor-plan",
        title: "6 个站点的月度计划已批准",
        time: "5月14日",
        status: "已清",
        tone: "success",
      },
    ],
  },
}

export const PERFORMANCE_RANGE_OPTIONS = Object.values(SHIFT_SNAPSHOTS).map(
  ({ label, value }) => ({ label, value })
)

export function fulfillmentSearchBlob(row: FulfillmentException): string {
  return [
    row.reference,
    row.customer,
    row.email,
    row.lane,
    row.facility,
    row.stage,
    row.promise,
    row.automation,
    row.owner,
    row.risk,
    row.status,
    String(row.units),
    String(row.value),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
}