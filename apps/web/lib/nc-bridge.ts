/**
 * NC/LIMS 只读桥客户端。老项目只在同步层用它（lib/limsync/sync.js:354,373），
 * 质量页改为直连桥取原始检测行，再在本层按老项目口径聚合。
 *
 * 桥在 NC_BRIDGE_TOKEN 启用后要求 Bearer 鉴权，凭据只走环境变量、不落代码；
 * 地址解析顺序：
 * 系统设置库内覆盖（bridge.baseUrl）→ 环境变量 NC_BRIDGE_URL。
 * 地址是页面可改配置，禁止放模块顶层常量，一律调用时读。
 */

import { getChannelValue } from "@/lib/channel-config"
import { resolveSafeChannelBaseUrl } from "@/lib/channel-url-guard"
import { bridgeAuthHeaders } from "@/lib/bridge-auth"

export async function bridgeBase(): Promise<string | null> {
  const value = await getChannelValue("bridge.baseUrl")
  return value || null
}

/** 桥偶发瞬时 504（LIMS 会话/闸门），默认重试 2 次；老项目 limsync 同样重试。
 *  调用方可按需传更短超时/更少尝试次数（如库存到货列：失败就降级，不长时间阻塞页面）。 */
export async function bridgeGet<T>(path: string, timeoutMs = 180_000, attempts = 3): Promise<T> {
  const base = await bridgeBase()
  if (!base) {
    throw new Error("未配置 NC/LIMS 桥地址（系统设置 → 外部通道，或环境变量 NC_BRIDGE_URL）")
  }
  const checked = await resolveSafeChannelBaseUrl(base, "NC/LIMS 桥地址")
  if (!checked.ok) {
    throw new Error(checked.error)
  }
  let lastError: unknown
  for (let attempt = 0; attempt < Math.max(1, attempts); attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetch(`${checked.normalized}${path}`, {
        signal: controller.signal,
        headers: bridgeAuthHeaders(),
        cache: "no-store",
        redirect: "error",
      })
      if (!res.ok) throw new Error(`NC/LIMS 桥 ${path} 返回 HTTP ${res.status}`)
      return (await res.json()) as T
    } catch (error) {
      lastError = error
    } finally {
      clearTimeout(timer)
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError))
}

/** NC 桥表状端点（/inventory、/rawmat）的统一返回结构。 */
export interface BridgeTable {
  total?: number
  count?: number
  truncated?: boolean
  columns: string[]
  zh_columns?: string[]
  rows: (string | number | null)[][]
}

/**
 * 按中文列名定位，全等匹配 + 命中唯一断言。
 *
 * 老系统踩过的坑：NC 视图改名/调序时 indexOf 会静默取错列（A_HGKW/A_HGWM
 * 的混乱即此）。缺列一律抛错，不用位置兜底 —— 宁可本轮失败告警，不可静默写错。
 */
export function columnIndex(payload: BridgeTable, names: string[]): number[] {
  const zh = Array.isArray(payload.zh_columns) ? payload.zh_columns : []
  const source = zh.length ? zh : payload.columns
  if (zh.length && zh.length !== payload.columns.length) {
    throw new Error(
      `NC 桥 zh_columns(${zh.length}) 与 columns(${payload.columns.length}) 数量不符，字段可能错位`
    )
  }
  return names.map((name) => {
    const hits = source.reduce<number[]>(
      (acc, col, i) => (col === name ? [...acc, i] : acc),
      []
    )
    if (hits.length > 1) {
      throw new Error(`NC 桥列名「${name}」命中 ${hits.length} 次（要求唯一）`)
    }
    if (hits.length === 0) {
      throw new Error(`NC 桥缺列「${name}」（视图可能改名/改序，拒绝静默继续）`)
    }
    return hits[0]
  })
}

/** 桥的吨值多为字符串且可能带千分位；空串归 0，再换成千克整数。 */
export function toKg(value: string | number | null | undefined): number {
  const text = String(value ?? "").replace(/,/g, "").trim()
  if (!text) return 0
  const n = Number(text)
  if (!Number.isFinite(n)) return 0
  return Math.round(n * 1000)
}

/**
 * 截断防护：桥的 truncated 是唯一可靠字段。/inventory 的 count 恒等于 total
 * （是"取回的总行数"），拿 count==total 做断言是空壳，别再用。
 */
export function assertNotTruncated(payload: BridgeTable, received: number, label: string) {
  if (payload.truncated === true) {
    throw new Error(
      `NC 桥 ${label} 被 limit 截断：truncated=true total=${payload.total} 实收=${received}`
    )
  }
  if (payload.truncated == null && payload.total != null && received !== Number(payload.total)) {
    throw new Error(
      `NC 桥 ${label} 返回不完整：total=${payload.total} 实收=${received}（可能被 limit 截断）`
    )
  }
  if (!received) throw new Error(`NC 桥 ${label} 返回 0 行，已取消同步以防清空数据`)
}
