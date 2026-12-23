/**
 * proxy 15 秒会话校验短缓存（globalThis 共享，跨 Next server chunk / HMR 生效）。
 *
 * ⛔ 不依赖 Prisma / node:crypto，避免把数据库驱动拉进 proxy bundle。
 * ⛔ 按 pc_sid token 建键（兼容测试用自定义 cookie 回退 raw key），并在登出、
 *    账号禁用、删号、改密/重置密码、调角色时即时失效，不再等满 15 秒 TTL。
 */
const SESSION_COOKIE_NAME = "pc_sid"
const SESSION_CACHE_TTL_MS = 15_000
const SESSION_CACHE_MAX = 500
const CACHE_KEY = Symbol.for("pcn.proxySessionCache")

export type CachedSessionProfile = {
  userId?: number
  role?: string | null
  name?: string
  username?: string
}

export type CachedSessionEntry = CachedSessionProfile & { expiresAt: number }

const globalForCache = globalThis as unknown as Record<
  symbol,
  Map<string, CachedSessionEntry> | undefined
>

function cacheStore(): Map<string, CachedSessionEntry> {
  if (!globalForCache[CACHE_KEY]) {
    globalForCache[CACHE_KEY] = new Map<string, CachedSessionEntry>()
  }
  return globalForCache[CACHE_KEY]
}

function extractSessionToken(cookieHeader: string | null | undefined): string | undefined {
  if (!cookieHeader) return undefined
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim()
    const eq = trimmed.indexOf("=")
    if (eq <= 0) continue
    if (trimmed.slice(0, eq).trim() === SESSION_COOKIE_NAME) {
      return trimmed.slice(eq + 1).trim() || undefined
    }
  }
  return undefined
}

export function sessionCacheKey(cookieHeader: string | null | undefined): string | null {
  if (!cookieHeader) return null
  const token = extractSessionToken(cookieHeader)
  if (token) return `sid:${token}`
  return `raw:${cookieHeader}`
}

export function getCachedSession(
  cookieHeader: string | null | undefined,
  now = Date.now()
): CachedSessionEntry | undefined {
  const key = sessionCacheKey(cookieHeader)
  if (!key) return undefined
  const store = cacheStore()
  const entry = store.get(key)
  if (!entry) return undefined
  if (entry.expiresAt <= now) {
    store.delete(key)
    return undefined
  }
  return entry
}

export function setCachedSession(
  cookieHeader: string | null | undefined,
  profile: CachedSessionProfile,
  now = Date.now()
): void {
  const key = sessionCacheKey(cookieHeader)
  if (!key) return
  const store = cacheStore()
  if (store.size >= SESSION_CACHE_MAX) {
    for (const [k, v] of store) {
      if (v.expiresAt <= now) store.delete(k)
    }
  }
  if (store.size >= SESSION_CACHE_MAX) store.clear()
  store.set(key, {
    ...profile,
    expiresAt: now + SESSION_CACHE_TTL_MS,
  })
}

export function invalidateSessionByCookie(
  cookieHeader: string | null | undefined
): void {
  const key = sessionCacheKey(cookieHeader)
  if (!key) return
  cacheStore().delete(key)
}

export function invalidateSessionByToken(token: string | undefined): void {
  if (!token) return
  cacheStore().delete(`sid:${token}`)
}

export function invalidateSessionsForUser(target: {
  userId?: number
  username?: string
  tokens?: string[]
  exceptToken?: string
}): void {
  const store = cacheStore()
  const exceptKey = target.exceptToken ? `sid:${target.exceptToken}` : ""
  if (target.tokens) {
    for (const t of target.tokens) {
      if (t && `sid:${t}` !== exceptKey) {
        store.delete(`sid:${t}`)
      }
    }
  }
  if (target.userId == null && !target.username) return
  for (const [key, entry] of store) {
    if (exceptKey && key === exceptKey) continue
    const matchId = target.userId != null && entry.userId === target.userId
    const matchName = Boolean(target.username && entry.username === target.username)
    if (matchId || matchName) {
      store.delete(key)
    }
  }
}

/** 测试隔离用：清空 proxy 会话缓存。 */
export function resetProxySessionCache(): void {
  cacheStore().clear()
}
