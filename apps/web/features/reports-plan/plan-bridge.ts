import { bridgeAuthHeaders } from "@/lib/bridge-auth"
import { resolveSafeChannelBaseUrl } from "@/lib/channel-url-guard"
import { bridgeBase } from "@/lib/nc-bridge"

const DEFAULT_LOCAL_BRIDGE = "http://127.0.0.1:18080"

export class PlanBridgeUnavailableError extends Error {
  readonly reason: "unconfigured" | "unreachable"

  constructor(message: string, reason: "unconfigured" | "unreachable") {
    super(message)
    this.name = "PlanBridgeUnavailableError"
    this.reason = reason
  }
}

/**
 * 解析计划报表使用的 NC 桥地址：
 * 1) 环境变量 PLAN_BRIDGE（历史兼容）；
 * 2) 系统设置 bridge.baseUrl / 环境变量 NC_BRIDGE_URL（与全站 nc-bridge 统一）；
 * 3) 若 NC_BRIDGE_URL 显式置空（""）视为无桥环境，直接抛 unconfigured，避免盲连 127.0.0.1:18080 刷错；
 * 4) 否则回落本机默认 http://127.0.0.1:18080（兼容本机开发与既有单测）。
 */
export async function resolvePlanBridgeUrl(): Promise<string> {
  const explicit = (process.env.PLAN_BRIDGE ?? "").trim().replace(/\/+$/, "")
  if (explicit) return explicit

  try {
    const configured = await bridgeBase()
    if (configured) return configured.replace(/\/+$/, "")
  } catch {
    // 单测可能只 mock 了 prisma.$queryRawUnsafe 而未提供 prisma.appSetting
  }

  if (
    process.env.NC_BRIDGE_URL !== undefined &&
    process.env.NC_BRIDGE_URL.trim() === ""
  ) {
    throw new PlanBridgeUnavailableError(
      "未配置 NC 桥地址（请设置 NC_BRIDGE_URL 或在系统设置 → 外部通道配置）",
      "unconfigured"
    )
  }

  return DEFAULT_LOCAL_BRIDGE
}

export async function fetchPlanBridgeJson(
  path: string,
  timeoutMs: number
): Promise<{ rows?: unknown[][] }> {
  const base = await resolvePlanBridgeUrl()
  const checked = await resolveSafeChannelBaseUrl(base, "NC 桥地址")
  if (!checked.ok) {
    throw new PlanBridgeUnavailableError(checked.error, "unreachable")
  }
  try {
    const res = await fetch(checked.normalized + path, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: bridgeAuthHeaders(),
      redirect: "error",
    })
    if (!res.ok) {
      throw new PlanBridgeUnavailableError(
        `桥请求失败 ${path}: HTTP ${res.status}`,
        "unreachable"
      )
    }
    return (await res.json()) as { rows?: unknown[][] }
  } catch (error) {
    if (error instanceof PlanBridgeUnavailableError) throw error
    const detail = error instanceof Error ? error.message : String(error)
    throw new PlanBridgeUnavailableError(
      detail || `桥请求失败 ${path}`,
      "unreachable"
    )
  }
}
