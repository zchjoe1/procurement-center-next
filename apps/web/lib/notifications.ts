import type { Notification } from "@/components/app-shell/notifications-data"

import { getCertAlerts } from "./cert-alerts"
import { prisma } from "./db"

/**
 * 顶栏铃铛的真实通知源（2026-12-21，替换模板演示数据）。
 *
 * 只读现有业务状态，不新增事件表：
 *  - 调度任务最近一轮未成功（job_state.status = "warn"）→ 每任务一条；
 *  - 供应商资质已过期（cert-alerts 缓存）→ 一条；
 *  - 当前账号未绑定 NC 工号（台账按工号分权后看不到数据）→ 一条。
 * 已读状态按账号存 app_setting（key = notifications.read.<userId>，值为已读通知 id 的 JSON 数组）。
 * 通知 id 按「事件源」稳定命名（job:<name> / cert:expired / profile:nc-person），
 * 同一事件重复生成时仍是同一条，已读不会被刷新掉。
 */

const READ_KEY_PREFIX = "notifications.read."
const READ_KEEP_MAX = 200

const JOB_LABELS: Record<string, string> = {
  "quality-sync": "质量数据同步",
  "inventory-sync": "库存同步",
  "invoice-sync": "采购发票同步",
  "ledger-sync": "台账同步",
  "market-sync": "行情同步",
  "db-backup": "数据库备份",
  "mail-sync": "邮箱凭证同步",
  "data-health": "数据健康巡检",
}

function readKey(userId: number) {
  return `${READ_KEY_PREFIX}${userId}`
}

function parseIds(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : []
  } catch {
    return []
  }
}

async function readReadIds(userId: number | null): Promise<Set<string>> {
  if (!userId) return new Set()
  const row = await prisma.appSetting.findUnique({
    where: { key: readKey(userId) },
    select: { value: true },
  })
  return new Set(row?.value ? parseIds(row.value) : [])
}

/** 当前账号的通知列表（按时间倒序；unread 已按已读记录判定）。 */
export async function getNotificationsForUser(
  username: string
): Promise<Notification[]> {
  const items: Omit<Notification, "unread">[] = []
  const now = new Date().toISOString()

  let user: { id: number; ncPerson: string } | null = null
  if (username) {
    user = await prisma.user.findUnique({
      where: { username },
      select: { id: true, ncPerson: true },
    })
  }

  // 1) 调度任务异常：status=warn 即最近一轮未成功（error 是当时落库的摘要）
  const jobs = await prisma.jobState.findMany({
    select: { name: true, status: true, error: true, lastAt: true },
  })
  for (const job of jobs) {
    if (job.status !== "warn") continue
    const label = JOB_LABELS[job.name] ?? job.name
    items.push({
      id: `job:${job.name}`,
      type: "system",
      variant: "destructive",
      title: `${label}最近一轮未成功`,
      body: job.error || "请到「系统设置 → 后台调度」查看任务状态。",
      at: job.lastAt || now,
      href: "/ledger/controls",
    })
  }

  // 2) 供应商资质到期（30 天窗口；数据自带 5 分钟缓存）
  try {
    const cert = await getCertAlerts()
    if (cert.expiredCount > 0) {
      items.push({
        id: "cert:expired",
        type: "approval",
        variant: "destructive",
        title: `${cert.expiredCount} 张供应商资质已过期`,
        body: "请尽快联系供应商换证，并更新资质档案。",
        at: cert.fetchedAt || now,
        href: "/ledger/suppliers/cert",
      })
    }
    const urgentOnly = Math.max(0, cert.urgentCount - cert.expiredCount)
    if (urgentOnly > 0) {
      items.push({
        id: "cert:urgent",
        type: "approval",
        variant: "warning",
        title: `${urgentOnly} 张供应商资质 7 天内到期`,
        body: "请提醒供应商续证，避免影响供货资质。",
        at: cert.fetchedAt || now,
        href: "/ledger/suppliers/cert",
      })
    }
  } catch {
    // 资质数据读不到时不让整条通知流失败
  }

  // 3) 未绑定 NC 工号：台账按工号分权后，未绑账号看不到合同/发票
  if (user && !user.ncPerson.trim()) {
    items.push({
      id: "profile:nc-person",
      type: "task",
      variant: "warning",
      title: "尚未绑定 NC 工号",
      body: "绑定后即可查看本人经办的合同与发票台账（右上角账号菜单 → 个人资料）。",
      at: now,
    })
  }

  const readIds = await readReadIds(user?.id ?? null)
  return items
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .map((item) => ({ ...item, unread: !readIds.has(item.id) }))
}

/** 服务端预取通知与同一时刻的基准毫秒，供 SSR/首帧相对时间一致。 */
export async function getNotificationsSnapshotForUser(
  username: string
): Promise<{ items: Notification[]; nowMs: number }> {
  const items = username ? await getNotificationsForUser(username) : []
  return { items, nowMs: Date.now() }
}

/**
 * 标记通知已读/恢复未读（upsert 到 app_setting）。
 * unread=true 用于「全部已读」后的撤回（Undo），把 ids 从已读集合里移除。
 */
export async function markNotificationsRead(
  userId: number,
  ids: string[],
  unread = false
): Promise<void> {
  const clean = ids.filter((id) => typeof id === "string" && id)
  if (clean.length === 0) return
  const current = await readReadIds(userId)
  for (const id of clean) {
    if (unread) current.delete(id)
    else current.add(id)
  }
  const next = Array.from(current).slice(-READ_KEEP_MAX)
  await prisma.appSetting.upsert({
    where: { key: readKey(userId) },
    create: { key: readKey(userId), value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  })
}
