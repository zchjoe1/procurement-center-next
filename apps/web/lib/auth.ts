import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto"

import { prisma } from "@/lib/db"
import { invalidateSessionByToken } from "@/lib/proxy-session-cache"
import { ensureUserColumns } from "@/lib/user-columns"

/**
 * 会话与口令校验。
 *
 * 从原 NestJS `auth.service.ts` 平移，口径一处没改：
 * - 密码是 `salt:hash`，scrypt N=16384 默认参数，与老采购中心 lib/auth.js 相同，
 *   老库迁移过来的 hash 直接能验。
 * - 会话有效期 7 天，token 存 `session` 表，浏览器只拿 HttpOnly cookie。
 */
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

/** Cookie 名与老系统一致，局域网内附件预览等资源请求也能带上。 */
export const SESSION_COOKIE = "pc_sid"

export type LoginResult =
  | { ok: true; token: string; expiresAt: Date; name: string }
  | { ok: false; error: string; reason?: "pending" | "disabled" }

function scryptAsync(password: string, salt: string, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(password, salt, keylen, (err, derivedKey) => {
      if (err) reject(err)
      else resolve(derivedKey)
    })
  })
}

/** 注册与登录共用同一套 scrypt 格式（`salt:hash`），与老库迁移来的 hash 兼容；异步执行避免阻塞事件循环。 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex")
  const derived = await scryptAsync(password, salt, 64)
  return `${salt}:${derived.toString("hex")}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!stored || stored.indexOf(":") < 0) return false
  const idx = stored.indexOf(":")
  const salt = stored.slice(0, idx)
  const hash = stored.slice(idx + 1)
  if (!salt || hash.length !== 128 || !/^[0-9a-f]+$/i.test(hash)) return false
  const calculated = await scryptAsync(password, salt, 64)
  try {
    return timingSafeEqual(Buffer.from(hash, "hex"), calculated)
  } catch {
    return false
  }
}

export async function login(
  username: string,
  password: string,
  loginIp = ""
): Promise<LoginResult> {
  await ensureUserColumns()
  const user = await prisma.user.findUnique({ where: { username } })
  // 不区分「用户不存在」和「密码错」，避免账号枚举。
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { ok: false, error: "用户名或密码错误" }
  }
  // 密码正确后才区分状态：只告诉本人，不向密码错误者泄露账号状态。
  // pending=待审批；disabled=被管理员禁用（含会话已清空，旧会话登录态也已失效）。
  if (user.status === "pending") {
    return { ok: false, error: "账号待管理员批准，请耐心等待", reason: "pending" }
  }
  if (user.status === "disabled") {
    return { ok: false, error: "账号已被禁用，请联系管理员", reason: "disabled" }
  }

  const token = randomBytes(24).toString("hex")
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS)
  await prisma.session.create({ data: { token, userId: user.id, expiresAt } })
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date(), lastLoginIp: loginIp },
  })

  return { ok: true, token, expiresAt, name: user.name || user.username }
}

export async function logout(token: string | undefined): Promise<void> {
  if (!token) return
  invalidateSessionByToken(token)
  await prisma.session.deleteMany({ where: { token } })
}

/** 会话带出的当前用户（含 role/status），供管理接口做权限判定。 */
export type SessionUser = {
  id: number
  username: string
  name: string
  role: string
  status: string
  /** 个人设置绑定的 NC 工号（未绑定为空串） */
  ncPerson: string
  /** 个人设置填写的联系邮箱（未填写为空串） */
  email: string
}

/** 查会话并带出用户；过期会话顺手清掉。 */
export async function getSessionUser(
  token: string | undefined
): Promise<SessionUser | null> {
  if (!token) return null
  await ensureUserColumns()
  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: true },
  })
  if (!session) return null
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { token } }).catch(() => {})
    return null
  }
  const { id, username, name, role, status, ncPerson, email } = session.user
  if (status !== "approved") {
    return null
  }
  return { id, username, name, role, status, ncPerson, email }
}

/** 校验会话是否有效；过期会话顺手清掉。 */
export async function checkSession(token: string | undefined): Promise<boolean> {
  return (await getSessionUser(token)) !== null
}

/** 取当前会话用户角色；proxy 与 app shell 用它做前端侧的角色判定，未登录返回 null。 */
export async function getSessionRole(
  token: string | undefined
): Promise<string | null> {
  return (await getSessionUser(token))?.role ?? null
}

/** 从原始 Cookie 头里取会话 token，不依赖框架的 cookie 解析器。 */
export function tokenFromCookie(header: string | null): string | undefined {
  if (!header) return undefined
  const hit = header
    .split(";")
    .map((part) => part.trim().split("="))
    .find(([key]) => key === SESSION_COOKIE)
  return hit?.[1]
}
