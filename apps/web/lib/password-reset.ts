import { prisma } from "@/lib/db"

/**
 * 忘记密码申请（管理员人工重置流程）。
 *
 * 系统没有对外发信通道，用户忘记密码时在登录页提交用户名；这里只记录一条
 * 「待处理申请」，由管理员在用户管理里重置密码。不存任何密码/令牌。
 * ⛔ 只对已批准账号建单；对外接口一律返回同一句提示，避免账号枚举。
 * 表用运行期 CREATE TABLE IF NOT EXISTS 幂等创建（生产镜像无 prisma CLI 迁移步骤）。
 */
export type PasswordResetRequest = {
  id: number
  userId: number
  username: string
  createdAt: string
}

let ready: Promise<void> | null = null

export function ensurePasswordResetTable(): Promise<void> {
  if (!ready) {
    ready = prisma
      .$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS password_reset_request (
          id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          username TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          created_at TEXT NOT NULL DEFAULT '',
          handled_at TEXT NOT NULL DEFAULT '',
          handled_by TEXT NOT NULL DEFAULT ''
        )`
      )
      .then(() => undefined)
      .catch((error) => {
        ready = null
        throw error
      })
  }
  return ready
}

/** 提交重置申请：账号不存在/未批准不建单，调用方统一回同一句提示。 */
export async function createResetRequest(username: string): Promise<boolean> {
  await ensurePasswordResetTable()
  const user = await prisma.user.findUnique({
    where: { username },
    select: { id: true, status: true },
  })
  if (!user || user.status !== "approved") return false

  const existing = await prisma.$queryRawUnsafe<{ id: number }[]>(
    `SELECT id FROM password_reset_request WHERE user_id = ? AND status = 'pending' LIMIT 1`,
    user.id
  )
  if (existing.length) return true

  await prisma.$executeRawUnsafe(
    `INSERT INTO password_reset_request (user_id, username, status, created_at) VALUES (?, ?, 'pending', ?)`,
    user.id,
    username,
    new Date().toISOString()
  )
  return true
}

export async function listPendingResetRequests(): Promise<PasswordResetRequest[]> {
  await ensurePasswordResetTable()
  const rows = await prisma.$queryRawUnsafe<
    { id: number; user_id: number; username: string; created_at: string }[]
  >(
    `SELECT id, user_id, username, created_at FROM password_reset_request WHERE status = 'pending' ORDER BY created_at ASC LIMIT 50`
  )
  return rows.map((r) => ({
    id: Number(r.id),
    userId: Number(r.user_id),
    username: r.username,
    createdAt: r.created_at,
  }))
}

/** 管理员重置该账号密码后，申请自动销账。 */
export async function markResetRequestsHandled(userId: number, actorName: string): Promise<void> {
  await ensurePasswordResetTable()
  await prisma.$executeRawUnsafe(
    `UPDATE password_reset_request SET status = 'done', handled_at = ?, handled_by = ? WHERE user_id = ? AND status = 'pending'`,
    new Date().toISOString(),
    actorName,
    userId
  )
}

export async function dismissResetRequest(id: number): Promise<boolean> {
  await ensurePasswordResetTable()
  const changed = await prisma.$executeRawUnsafe(
    `DELETE FROM password_reset_request WHERE id = ? AND status = 'pending'`,
    id
  )
  return changed > 0
}
