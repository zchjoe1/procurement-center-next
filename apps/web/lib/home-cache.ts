/**
 * 首页聚合查询进程内缓存（与 purchase-analysis / star-map / qualitySnapshot 同范式）。
 *
 * 首页 `/` 每次 SSR 并行触发 4 组聚合（home-kpi / home-procurement-trend /
 * home-stock-trend / home-kpi-trend），其中 3 组需要扫描 25 万行 purchase_invoice。
 * 统一挂在 globalThis，5 分钟 TTL + 并发 in-flight 去重 + 按 epoch 防写脏，
 * 并在 invoice-sync / inventory-sync 写库完成后精准失效。
 */

export const HOME_CACHE_TTL_MS = 5 * 60 * 1000

export type HomeCacheKey =
  | "home-kpi"
  | "home-procurement-trend"
  | "home-stock-trend"
  | "home-kpi-trend"

type Entry = { at: number; data: unknown }

type HomeCacheStore = {
  entries: Map<HomeCacheKey, Entry>
  inflight: Map<HomeCacheKey, Promise<unknown>>
  epochs: Map<HomeCacheKey, number>
}

const GLOBAL_KEY = "__pcnHomeCacheV1__"

function store(): HomeCacheStore {
  const g = globalThis as unknown as Record<string, HomeCacheStore | undefined>
  if (!g[GLOBAL_KEY]) {
    g[GLOBAL_KEY] = {
      entries: new Map(),
      inflight: new Map(),
      epochs: new Map(),
    }
  }
  return g[GLOBAL_KEY]!
}

function invalidateKeys(keys: readonly HomeCacheKey[]): void {
  const s = store()
  for (const key of keys) {
    s.epochs.set(key, (s.epochs.get(key) ?? 0) + 1)
    s.entries.delete(key)
    s.inflight.delete(key)
  }
}

export async function cachedHomeQuery<T>(
  key: HomeCacheKey,
  compute: () => Promise<T>
): Promise<T> {
  const s = store()
  const hit = s.entries.get(key)
  if (hit && Date.now() - hit.at < HOME_CACHE_TTL_MS) {
    return hit.data as T
  }

  const pending = s.inflight.get(key)
  if (pending) {
    return pending as Promise<T>
  }

  const epoch = s.epochs.get(key) ?? 0
  const task = compute()
    .then((data) => {
      if ((s.epochs.get(key) ?? 0) === epoch) {
        s.entries.set(key, { at: Date.now(), data })
      }
      return data
    })
    .finally(() => {
      if (s.inflight.get(key) === task) {
        s.inflight.delete(key)
      }
    })

  s.inflight.set(key, task)
  return task
}

export function invalidateHomeKpi(): void {
  invalidateKeys(["home-kpi"])
}

export function invalidateHomeProcurementTrend(): void {
  invalidateKeys(["home-procurement-trend"])
}

export function invalidateHomeStockTrend(): void {
  invalidateKeys(["home-stock-trend"])
}

export function invalidateHomeKpiTrend(): void {
  invalidateKeys(["home-kpi-trend"])
}

/** 发票同步完成后调用：清所有读取 purchase_invoice 的首页聚合缓存。 */
export function invalidateHomeInvoiceCaches(): void {
  invalidateKeys(["home-kpi", "home-procurement-trend", "home-kpi-trend"])
}

/** 库存同步完成后调用：清所有读取 inventory_item / inventory_day_total / coverage_snapshot 的首页聚合缓存。 */
export function invalidateHomeInventoryCaches(): void {
  invalidateKeys(["home-kpi", "home-stock-trend", "home-kpi-trend"])
}

export function invalidateHomeCaches(): void {
  invalidateKeys([
    "home-kpi",
    "home-procurement-trend",
    "home-stock-trend",
    "home-kpi-trend",
  ])
}
