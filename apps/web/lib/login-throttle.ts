/**
 * 登录失败限速：按 (用户名, IP) 计数。
 *
 * 规则：同一组合累计 5 次失败 → 锁 5 分钟；解锁后再次触发失败 → 10 分钟，
 * 之后每次翻倍，上限 30 分钟。成功登录清零。
 *
 * 为什么放进程内存：够挡住脚本爆破，且不依赖任何外部服务；
 * ⛔ 不做用户枚举——锁定与密码错都回同一句话，不区分账号是否存在。
 */
const MAX_FAILS = 5
const BASE_LOCK_MS = 5 * 60 * 1000
const MAX_LOCK_MS = 30 * 60 * 1000
const MAX_ENTRIES = 5000

type Entry = { fails: number; locks: number; lockedUntil: number }

const store = new Map<string, Entry>()

export function throttleKey(username: string, ip: string): string {
  return `${String(username ?? "").trim().toLowerCase()}|${String(ip ?? "").trim()}`
}

function prune(now: number) {
  if (store.size <= MAX_ENTRIES) return
  for (const [key, entry] of store) {
    if (entry.lockedUntil < now && entry.fails === 0) store.delete(key)
    if (store.size <= MAX_ENTRIES / 2) break
  }
}

/** 剩余锁定时长（秒）；0 表示未锁定。 */
export function lockedSeconds(key: string, now = Date.now()): number {
  const entry = store.get(key)
  if (!entry || entry.lockedUntil <= now) return 0
  return Math.ceil((entry.lockedUntil - now) / 1000)
}

/** 记一次失败；达到阈值就开锁，返回锁定时长（秒，0 表示尚未锁）。 */
export function recordFailure(key: string, now = Date.now()): number {
  const entry = store.get(key) ?? { fails: 0, locks: 0, lockedUntil: 0 }
  entry.fails += 1
  if (entry.fails >= MAX_FAILS) {
    const lockMs = Math.min(BASE_LOCK_MS * 2 ** entry.locks, MAX_LOCK_MS)
    entry.locks += 1
    entry.fails = 0
    entry.lockedUntil = now + lockMs
  }
  store.set(key, entry)
  prune(now)
  return lockedSeconds(key, now)
}

/** 成功登录（或管理员解锁）后清零。 */
export function clearFailures(key: string): void {
  store.delete(key)
}

/** 测试隔离用：清空全部计数。 */
export function resetLoginThrottle(): void {
  store.clear()
}

export const LOGIN_THROTTLE = { MAX_FAILS, BASE_LOCK_MS, MAX_LOCK_MS } as const
