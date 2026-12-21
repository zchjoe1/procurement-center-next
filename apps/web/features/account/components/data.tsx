import { type ReactNode } from "react"
import { SlidersHorizontalIcon, UserIcon } from "lucide-react"

import { BRAND } from "@/components/app-shell/data"

// 账号设置对话框的数据。ReUI Dialog 10 原版是 Mira 的 SaaS demo（工作区/
// 团队/账单），采购中心没有这些业务，按老板口径（2026-12-04）业务化收敛：
// 只留「个人资料」「偏好设置」两个 tab，偏好项只保留真实生效的两个
// （主题接 next-themes，登录落地页存 localStorage 由登录跳转消费）。

export type ProfileDialogTab = "profile" | "preferences"

interface ProfileDialogTabRecord {
  value: ProfileDialogTab
  label: string
  title: string
  description: string
  icon: ReactNode
}

export interface ProfileSelectOption {
  value: string
  label: string
  description: string
}

export const PROFILE_DIALOG_SURFACE = {
  profilePhotoLabel: "头像",
  profilePhotoDescription: "侧栏账号处显示，取姓名缩写。",
  nameLabel: "姓名",
  nameDescription: "登录账号的显示名。",
  usernameLabel: "用户名",
  usernameDescription: "登录账号，由管理员在用户审批中管理。",
  roleLabel: "角色",
  roleDescription: "决定功能与写入权限，由管理员分配。",
  statusLabel: "账号状态",
  statusDescription: "停用账号无法登录。",
  themeLabel: "主题",
  themeDescription: "浅色 / 深色 / 跟随系统，保存后立即生效。",
  landingLabel: "登录后打开",
  landingDescription: "登录成功后直接进入的板块，保存后下次登录生效。",
  cancelLabel: "取消",
  saveLabel: "保存",
} as const

/** 主题三项，value 与 next-themes 的取值一致。 */
export const THEME_OPTIONS: ProfileSelectOption[] = [
  {
    value: "system",
    label: "跟随系统",
    description: "按设备的浅色 / 深色设置",
  },
  {
    value: "light",
    label: "浅色",
    description: "明亮界面",
  },
  {
    value: "dark",
    label: "深色",
    description: "低光环境界面",
  },
]

/** 登录落地页：业务板块白名单，引用导航的 title/href 保持同源。 */
export const LANDING_VIEW_OPTIONS: ProfileSelectOption[] = [
  { value: "/", label: "首页", description: "库存与采购的全局概览" },
  { value: "/inventory/product", label: "产品库存", description: "现存量与预警" },
  { value: "/inventory/material", label: "材料库存", description: "原材料现存量" },
  { value: "/analysis/procurement", label: "采购分析", description: "价格与缺口" },
  { value: "/analysis/quality", label: "质量分析", description: "检测合格率" },
  { value: "/ledger/standards", label: "标准知识库", description: "标准与比对" },
]

/** localStorage 的落地页 key，登录成功后由 auth-1 读取跳转。 */
export const LANDING_STORAGE_KEY = "pc_landing"

export const PROFILE_DIALOG_TABS: ProfileDialogTabRecord[] = [
  {
    value: "profile",
    label: "个人资料",
    title: "个人资料",
    description: "查看当前登录账号的信息。",
    icon: <UserIcon aria-hidden="true" />,
  },
  {
    value: "preferences",
    label: "偏好设置",
    title: "偏好设置",
    description: "界面主题、登录后的默认板块与发票凭证邮箱。",
    icon: <SlidersHorizontalIcon aria-hidden="true" />,
  },
]

/** 侧栏账号菜单副标题与页脚显示用（原 plan/支持邮箱等 demo 项已删）。 */
export const ACCOUNT_SUMMARY = {
  workspace: BRAND.product,
} as const
