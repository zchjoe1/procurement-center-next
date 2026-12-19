import { type ComponentType, type ReactNode, type SVGProps } from "react"
import {
  Headphones,
  MailIcon,
  CalendarIcon,
  FileTextIcon,
  SparklesIcon,
  Building2Icon,
  FlameIcon,
  LayersIcon,
  GemIcon,
  ZapIcon,
  BoxesIcon,
  WindIcon,
  WrenchIcon,
  PackageIcon,
  CircleDotIcon,
  FlaskConicalIcon,
  ShieldCheckIcon,
  TruckIcon,
} from "lucide-react"

// ── Types ──

export type Lifecycle = "Lead" | "MQL" | "SQL" | "Opportunity" | "Customer"
export type ActivityType = "Call" | "Email" | "Meeting" | "Note" | "Demo"

export interface IOwner {
  name: string
  avatar: string
  initials: string
}

export interface IContact {
  id: string
  name: string
  avatar: string
  initials: string
  email: string
  company: string
  owner: IOwner
  lifecycle: Lifecycle
  lastActivityType: ActivityType
  lastActivityLabel: string
  openDeals: number
  openDealsValue: number
}

// ── 合作等级徽章 ──

export const lifecycleToneClass: Record<Lifecycle, string> = {
  Lead: "bg-muted-foreground",
  MQL: "bg-sky-500",
  SQL: "bg-violet-500",
  Opportunity: "bg-amber-500",
  Customer: "bg-emerald-500",
}

export const LIFECYCLE_OPTIONS: { value: Lifecycle; label: string }[] = [
  { value: "Lead", label: "潜在" },
  { value: "MQL", label: "初步接洽" },
  { value: "SQL", label: "合格供应商" },
  { value: "Opportunity", label: "定点候选" },
  { value: "Customer", label: "正式供应商" },
]

// ── 最近动态图标 ──

export const activityIcon: Record<ActivityType, ReactNode> = {
  Call: (
    <Headphones className="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
  ),
  Email: (
    <MailIcon className="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
  ),
  Meeting: (
    <CalendarIcon className="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
  ),
  Note: (
    <FileTextIcon className="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
  ),
  Demo: (
    <SparklesIcon className="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
  ),
}

type CategoryIconComponent = ComponentType<SVGProps<SVGSVGElement>>

const CATEGORY_ICONS: Record<string, CategoryIconComponent> = {
  特钢: FlameIcon,
  炉料: LayersIcon,
  有色金属: GemIcon,
  焊材: ZapIcon,
  辅料: BoxesIcon,
  耐火材料: WindIcon,
  标准件: WrenchIcon,
  机电: PackageIcon,
  化工: FlaskConicalIcon,
  劳保: ShieldCheckIcon,
  物流: TruckIcon,
}

export function AccountLogo({
  company,
  className = "size-4",
}: {
  company: string
  className?: string
}) {
  const Icon = CATEGORY_ICONS[company]
  if (!Icon) return <Building2Icon className={className} aria-hidden="true" />
  return <Icon className={className} aria-hidden="true" focusable="false" />
}

// ── 采购负责人 ──

const WANG: IOwner = {
  name: "王敏",
  avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=96&h=96&dpr=2&q=80",
  initials: "王",
}
const LI: IOwner = {
  name: "李雷",
  avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=96&h=96&dpr=2&q=80",
  initials: "李",
}
const ZHANG: IOwner = {
  name: "张宁",
  avatar: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=96&h=96&dpr=2&q=80",
  initials: "张",
}
const LIU: IOwner = {
  name: "刘洋",
  avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=96&h=96&dpr=2&q=80",
  initials: "刘",
}
const CHEN: IOwner = {
  name: "陈晨",
  avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=96&h=96&dpr=2&q=80",
  initials: "陈",
}
const ZHAO: IOwner = {
  name: "赵雪",
  avatar: "https://images.unsplash.com/photo-1519699047748-de8e457a634e?w=96&h=96&dpr=2&q=80",
  initials: "赵",
}

export const OWNERS: IOwner[] = [WANG, LI, ZHANG, LIU, CHEN, ZHAO]

// ── 供应商档案（11 家） ──

export const CONTACTS: IContact[] = [
  {
    id: "1",
    name: "华东特钢",
    avatar: "https://images.unsplash.com/photo-1567789884554-0b844b597180?w=160&h=160&dpr=2&q=80",
    initials: "华",
    email: "contact@huadongsteel.cn",
    company: "特钢",
    owner: WANG,
    lifecycle: "Opportunity",
    lastActivityType: "Demo",
    lastActivityLabel: "2 小时前",
    openDeals: 2,
    openDealsValue: 84000,
  },
  {
    id: "2",
    name: "攀枝花钢铁",
    avatar: "https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=160&h=160&dpr=2&q=80",
    initials: "攀",
    email: "sales@pzhsteel.cn",
    company: "特钢",
    owner: LI,
    lifecycle: "Customer",
    lastActivityType: "Meeting",
    lastActivityLabel: "昨天",
    openDeals: 1,
    openDealsValue: 42000,
  },
  {
    id: "3",
    name: "西部炉料",
    avatar: "https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?w=160&h=160&dpr=2&q=80",
    initials: "西",
    email: "trade@westcharge.cn",
    company: "炉料",
    owner: LIU,
    lifecycle: "SQL",
    lastActivityType: "Call",
    lastActivityLabel: "3 天前",
    openDeals: 1,
    openDealsValue: 28000,
  },
  {
    id: "4",
    name: "瑞康新材",
    avatar: "https://images.unsplash.com/photo-1586864387967-d02ef85d93e8?w=160&h=160&dpr=2&q=80",
    initials: "瑞",
    email: "biz@ruikang.cn",
    company: "化工",
    owner: CHEN,
    lifecycle: "MQL",
    lastActivityType: "Email",
    lastActivityLabel: "5 天前",
    openDeals: 0,
    openDealsValue: 0,
  },
  {
    id: "5",
    name: "中盛有色",
    avatar: "https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?w=160&h=160&dpr=2&q=80",
    initials: "中",
    email: "sales@zsnonferrous.cn",
    company: "有色金属",
    owner: WANG,
    lifecycle: "Opportunity",
    lastActivityType: "Meeting",
    lastActivityLabel: "1 天前",
    openDeals: 2,
    openDealsValue: 56000,
  },
  {
    id: "6",
    name: "森源耐火",
    avatar: "https://images.unsplash.com/photo-1590247813693-5541d1c609fd?w=160&h=160&dpr=2&q=80",
    initials: "森",
    email: "contact@senyuan.cn",
    company: "耐火材料",
    owner: ZHANG,
    lifecycle: "Lead",
    lastActivityType: "Note",
    lastActivityLabel: "1 周前",
    openDeals: 0,
    openDealsValue: 0,
  },
  {
    id: "7",
    name: "Atlas 货运",
    avatar: "https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?w=160&h=160&dpr=2&q=80",
    initials: "A",
    email: "service@atlasfreight.cn",
    company: "物流",
    owner: LIU,
    lifecycle: "Customer",
    lastActivityType: "Call",
    lastActivityLabel: "4 小时前",
    openDeals: 1,
    openDealsValue: 38000,
  },
  {
    id: "8",
    name: "寰宇焊材",
    avatar: "https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?w=160&h=160&dpr=2&q=80",
    initials: "寰",
    email: "sales@orbitweld.cn",
    company: "焊材",
    owner: LI,
    lifecycle: "SQL",
    lastActivityType: "Demo",
    lastActivityLabel: "6 小时前",
    openDeals: 1,
    openDealsValue: 31000,
  },
  {
    id: "9",
    name: "量子器件",
    avatar: "https://images.unsplash.com/photo-1518770660439-4636190af475?w=160&h=160&dpr=2&q=80",
    initials: "量",
    email: "biz@quantadev.cn",
    company: "机电",
    owner: CHEN,
    lifecycle: "MQL",
    lastActivityType: "Email",
    lastActivityLabel: "2 天前",
    openDeals: 0,
    openDealsValue: 0,
  },
  {
    id: "10",
    name: "岭峰标准件",
    avatar: "https://images.unsplash.com/photo-1530124566582-a618bc2615dc?w=160&h=160&dpr=2&q=80",
    initials: "岭",
    email: "sales@ridgefastener.cn",
    company: "标准件",
    owner: ZHAO,
    lifecycle: "Opportunity",
    lastActivityType: "Meeting",
    lastActivityLabel: "昨天",
    openDeals: 1,
    openDealsValue: 67000,
  },
  {
    id: "11",
    name: "顶峰劳保",
    avatar: "https://images.unsplash.com/photo-1521369909029-2afed882baee?w=160&h=160&dpr=2&q=80",
    initials: "顶",
    email: "contact@summitppe.cn",
    company: "劳保",
    owner: ZHANG,
    lifecycle: "Lead",
    lastActivityType: "Note",
    lastActivityLabel: "9 天前",
    openDeals: 0,
    openDealsValue: 0,
  },
]

export const ACCOUNT_COUNT = new Set(CONTACTS.map((c) => c.company)).size
