export type MemberStatus = "Active" | "Invited" | "Suspended" | "Deactivated"
export type MemberRole =
  | "Owner"
  | "Admin"
  | "Member"
  | "Billing"
  | "Guest"
  | "Support Agent"
export interface IMember {
  id: string
  /** 真实用户数字 id，操作接口用 */
  userId: number
  /** 业务原始角色 / 状态，写回接口用 */
  rawRole: "admin" | "viewer"
  rawStatus: "approved" | "pending" | "disabled"
  name: string
  avatar: string
  /** 登录账号（username） */
  username: string
  /** 个人设置绑定的联系邮箱；未填为空串 */
  email: string
  /** 个人设置绑定的 NC 工号；未绑为空串 */
  ncPerson: string
  /** 最近一次登录 IP；无记录为空串 */
  loginIp: string
  role: MemberRole
  title: string
  status: MemberStatus
  lastActive: string
  lastActiveIso: string
}

// ── Status + role order (filter + bulk options) ──

export const STATUS_ORDER: MemberStatus[] = [
  "Active",
  "Invited",
  "Suspended",
  "Deactivated",
]

export const ROLE_ORDER: MemberRole[] = [
  "Owner",
  "Admin",
  "Member",
  "Billing",
  "Guest",
  "Support Agent",
]

/** 中文显示标签：内部枚举保持模板原值，只在展示层汉化。 */
export const ROLE_LABELS: Record<MemberRole, string> = {
  Owner: "所有者",
  Admin: "管理员",
  Member: "成员",
  Billing: "财务",
  Guest: "访客",
  "Support Agent": "支持人员",
}

export const STATUS_LABELS: Record<MemberStatus, string> = {
  Active: "正常",
  Invited: "待审批",
  Suspended: "已停用",
  Deactivated: "已注销",
}

/** Roles offered in the bulk change-role control. 本系统只有管理员 / 普通用户两种角色。 */
export const BULK_ROLE_OPTIONS: { value: MemberRole; label: string }[] = [
  { value: "Member", label: "成员" },
  { value: "Admin", label: "管理员" },
]

// ── 真实数据 ──

/** /api/admin/users 返回的用户结构 */
export interface ApiUser {
  id: number
  username: string
  name: string | null
  role: string
  status: string
  lastLoginAt: string | null
  lastLoginIp?: string | null
  ncPerson?: string | null
  email?: string | null
  createdAt: string
}

/** 绝对时间（东八区），无登录记录显示「—」，不编造相对时间。 */
function formatActivity(iso: string | null): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return "—"
  const pad = (n: number) => String(n).padStart(2, "0")
  const fmt = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
  const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]))
  return `${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`
}

/** 把真实业务用户映射为模板展示结构；视觉字段（Auth / Teams / Seat 等）如实填写，不编造 SSO 数据。 */
export function mapApiUser(user: ApiUser, currentId: number): IMember {
  const rawRole: "admin" | "viewer" = user.role === "admin" ? "admin" : "viewer"
  const rawStatus: "approved" | "pending" | "disabled" =
    user.status === "approved" || user.status === "pending"
      ? user.status
      : "disabled"

  const role: MemberRole = rawRole === "admin" ? "Admin" : "Member"
  const status: MemberStatus =
    rawStatus === "approved"
      ? "Active"
      : rawStatus === "pending"
        ? "Invited"
        : "Suspended"

  return {
    id: `usr_${user.id}`,
    userId: user.id,
    rawRole,
    rawStatus,
    name: user.name || user.username,
    avatar: "",
    username: user.username,
    email: user.email || "",
    ncPerson: user.ncPerson || "",
    loginIp: user.lastLoginIp || "",
    role,
    title: user.id === currentId ? "当前登录账号" : "采购中心账号",
    status,
    lastActive: formatActivity(user.lastLoginAt),
    lastActiveIso: user.lastLoginAt ?? "",
  }
}

/** 初始为空，页面挂载后由 /api/admin/users 填充 */
export const MEMBERS: IMember[] = []
