/**
 * LIMS 只读桥客户端（质量模块专用）。
 *
 * 与 Nest 版的 linms-bridge.ts 保持一比一：单次请求 + 超时即失败，
 * 不做重试 —— 同步与明细页都靠「快速失败 + 库内快照兜底」保证页面不挂，
 * 重试只会把 30 秒的故障拖成 90 秒的白屏。
 */

import { getChannelValue } from "@/lib/channel-config"
import { resolveSafeChannelBaseUrl } from "@/lib/channel-url-guard"
import { bridgeAuthHeaders } from "@/lib/bridge-auth"

const DEFAULT_BASE = "http://127.0.0.1:18080"

/** 地址解析：系统设置库内覆盖 → 环境变量 → 内网默认。页面可改，调用时读。 */
export async function qualityBridgeBase(): Promise<string> {
  const stored = await getChannelValue("bridge.baseUrl")
  return (stored || process.env.NC_BRIDGE_URL || DEFAULT_BASE).replace(/\/$/, "")
}

export async function qualityBridgeGet<T>(
  path: string,
  timeoutMs = 30000
): Promise<T> {
  const checked = await resolveSafeChannelBaseUrl(
    await qualityBridgeBase(),
    "LIMS 桥地址"
  )
  if (!checked.ok) {
    throw new Error(checked.error)
  }
  const res = await fetch(`${checked.normalized}${path}`, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: "application/json", ...bridgeAuthHeaders() },
    cache: "no-store",
    redirect: "error",
  })
  if (!res.ok) throw new Error(`LIMS 桥 ${path} 返回 HTTP ${res.status}`)
  return (await res.json()) as T
}

/** 桥返回 columns + rows（每行是数组），按列名取字段。 */
export function rowsOf(payload: {
  columns?: string[]
  rows?: unknown[][]
}): Record<string, string>[] {
  const columns = payload.columns ?? []
  const index = new Map(columns.map((name, at) => [name, at]))
  return (payload.rows ?? []).map((row) => {
    const out: Record<string, string> = {}
    for (const [name, at] of index) out[name] = String(row[at] ?? "")
    return out
  })
}
