import { type ReactNode } from "react"
import {
  Building2Icon,
  BadgeCheckIcon,
  CalendarClockIcon,
  FileCheck2Icon,
} from "lucide-react"

export type BottomType = "logo" | "badge" | "avatars" | null

export interface ICard {
  label: string
  icon: ReactNode
  primary: string
  primaryHref?: string
  secondary: string
  bottom: BottomType
  bottomLogo?: string
  badgeLabel?: string
}

// 供应商 KPI：沿用原版四卡口径（总数 / 已定点 / 资质到期 / 资质覆盖）
export const CARDS: ICard[] = [
  {
    label: "供应商总数",
    icon: <Building2Icon aria-hidden />,
    primary: "11 家",
    secondary: "已定点 5 · 非定点 6",
    bottom: null,
  },
  {
    label: "已定点",
    icon: <BadgeCheckIcon aria-hidden />,
    primary: "5 家",
    secondary: "占比 45%",
    bottom: "badge",
    badgeLabel: "定点",
  },
  {
    label: "资质到期",
    icon: <CalendarClockIcon aria-hidden />,
    primary: "3 项",
    secondary: "即将到期 2 · 已过期 1",
    bottom: null,
  },
  {
    label: "资质覆盖",
    icon: <FileCheck2Icon aria-hidden />,
    primary: "9 家",
    secondary: "有效证书 14 张 · 覆盖 82%",
    bottom: null,
  },
]
