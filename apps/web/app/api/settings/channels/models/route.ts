import { NextRequest, NextResponse } from "next/server"

import { resolveSafeChannelBaseUrl } from "@/lib/channel-url-guard"
import { llmConfig } from "@/lib/llm"
import { requireAdmin } from "@/lib/require-admin"

/**
 * 识别模型下拉选项：仅管理员可读。
 *
 * 服务端调用大模型网关 `GET {llm.baseUrl}/models`（带 Bearer Key），
 * 只回模型 id 列表，绝不回传 Key / 网关原始响应；超时或失败返回可读错误，
 * 设置页在失败时回退为手动填写模型 id。
 */
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const MODELS_TIMEOUT_MS = 10_000

export async function GET(request: NextRequest) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const { baseUrl, apiKey } = await llmConfig()
  if (!baseUrl) {
    return NextResponse.json(
      { ok: false, error: "未配置大模型网关地址（系统设置 → 外部通道 → 大模型网关）" },
      { status: 400 }
    )
  }
  const checked = await resolveSafeChannelBaseUrl(baseUrl, "大模型网关地址")
  if (!checked.ok) {
    return NextResponse.json(
      {
        ok: false,
        error:
          checked.reason === "dns"
            ? `无法连接大模型网关：${checked.error}`
            : checked.error,
      },
      { status: checked.reason === "dns" ? 502 : 400 }
    )
  }
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "未配置大模型网关 Key（系统设置 → 外部通道 → 大模型网关）" },
      { status: 400 }
    )
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), MODELS_TIMEOUT_MS)
  try {
    const res = await fetch(`${checked.normalized}/models`, {
      headers: {
        Authorization: "Bearer " + apiKey,
        Accept: "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
      redirect: "error",
    })
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: `网关返回 HTTP ${res.status}（Key 可能无效或网关不可用）` },
        { status: 502 }
      )
    }
    let payload: unknown
    try {
      payload = await res.json()
    } catch {
      return NextResponse.json(
        { ok: false, error: "网关返回的模型列表不是合法 JSON" },
        { status: 502 }
      )
    }
    const list = (payload as { data?: unknown } | null)?.data
    if (!Array.isArray(list)) {
      return NextResponse.json(
        { ok: false, error: "网关返回的模型列表格式不正确（缺少 data 数组）" },
        { status: 502 }
      )
    }
    const ids: string[] = []
    const seen = new Set<string>()
    for (const item of list) {
      const raw =
        typeof item === "string"
          ? item
          : item && typeof item === "object"
            ? (item as { id?: unknown }).id
            : undefined
      const id = typeof raw === "string" ? raw.trim() : ""
      if (!id || seen.has(id)) continue
      seen.add(id)
      ids.push(id)
    }
    return NextResponse.json({ ok: true, models: ids })
  } catch (error) {
    const err = error as Error
    if (err?.name === "AbortError") {
      return NextResponse.json(
        { ok: false, error: `读取模型列表超时（${MODELS_TIMEOUT_MS / 1000} 秒内无响应）` },
        { status: 504 }
      )
    }
    return NextResponse.json(
      { ok: false, error: "无法连接大模型网关：" + (err?.message || String(error)) },
      { status: 502 }
    )
  } finally {
    clearTimeout(timer)
  }
}
