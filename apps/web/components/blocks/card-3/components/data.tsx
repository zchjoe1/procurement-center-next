import { type ReactNode } from "react"
import { BarChart3Icon, WalletIcon, CircleDollarSignIcon } from "lucide-react"

import {
  CONTACTS,
  LIFECYCLE_OPTIONS,
  type IContact,
} from "@/components/blocks/solution-crm-3/components/data"

export interface StatItem {
  value: string
  label: string
}

export interface FundingSource {
  name: string
  amount: string
  icon: ReactNode
  tileClassName: string
}

export interface SupplierProfile {
  contact: IContact
  name: string
  status: string
  qualification: string
  email: string
  avatarSrc: string
  stats: StatItem[]
  sources: FundingSource[]
}

const SUPPLIES: Record<string, [string, string, string]> = {
  华东特钢: ["螺纹钢 · HRB400", "钢坯 · Q235", "盘条 · H08A"],
  攀枝花钢铁: ["热轧卷板", "中厚板", "钢坯"],
  西部炉料: ["萤石", "中碳锰铁", "金属铬"],
  瑞康新材: ["铝矾土 80#", "耐火泥", "高铝砖"],
  中盛有色: ["A00 铝", "1# 铜", "1# 镍"],
  森源耐火: ["镁砂", "耐火浇注料", "硅砖"],
  "Atlas 货运": ["干线运输", "仓储配送", "吊装服务"],
  寰宇焊材: ["药芯焊丝", "焊条 · J422", "焊剂"],
  量子器件: ["轴承", "传感器", "电控模块"],
  岭峰标准件: ["高强度螺栓", "螺母", "垫圈"],
  顶峰劳保: ["防护服", "安全帽", "劳保鞋"],
}

const fmtMoney = (v: number) => (v >= 1000 ? `¥${(v / 1000).toFixed(0)}K` : `¥${v}`)

function sourcesFor(name: string): FundingSource[] {
  const list = SUPPLIES[name] ?? ["主供物资", "辅供物资", "备选物资"]
  const tones = [
    "bg-invert text-invert-foreground",
    "bg-[oklch(0.54_0.25_292)] text-[oklch(0.98_0.01_292)]",
    "bg-[oklch(0.78_0.18_79)] text-[oklch(0.99_0.01_88)]",
  ]
  const icons = [BarChart3Icon, WalletIcon, CircleDollarSignIcon]
  return list.map((item, i) => ({
    name: item,
    amount: i === 0 ? "主供" : i === 1 ? "辅供" : "备选",
    tileClassName: tones[i],
    icon: (() => {
      const Icon = icons[i]
      return <Icon aria-hidden="true" />
    })(),
  }))
}

// 演示资质状态：仅用于预览筛选与角标，接真实接口时应由资质有效期推导
const QUALIFICATION_BY_ID: Record<string, string> = {
  "1": "即将到期",
  "3": "已过期",
  "5": "即将到期",
  "9": "已过期",
}

// 供应商档案卡数据（11 家，复用 crm-3 的供应商源）
export const SUPPLIER_CARDS: SupplierProfile[] = CONTACTS.map((contact) => ({
  contact,
  name: contact.name,
  status:
    LIFECYCLE_OPTIONS.find((o) => o.value === contact.lifecycle)?.label ??
    "潜在",
  qualification: QUALIFICATION_BY_ID[contact.id] ?? "有效",
  email: contact.email,
  avatarSrc: contact.avatar,
  stats: [
    { value: contact.company, label: "主营品类" },
    {
      value: contact.openDeals > 0 ? fmtMoney(contact.openDealsValue) : "—",
      label: "在途订单",
    },
    { value: contact.lastActivityLabel, label: "最近动态" },
  ],
  sources: sourcesFor(contact.name),
}))
