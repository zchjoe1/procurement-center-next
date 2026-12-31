import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { bridgeAuthHeaders } from "@/lib/bridge-auth"
import { getChannelValue, setLastTest } from "@/lib/channel-config"
import { resolveSafeChannelBaseUrl } from "@/lib/channel-url-guard"

/**
 * 外部通道探活（系统设置页「测试连通」按钮）。仅管理员。
 *
 * bridge：对桥根地址发一次短超时 GET —— 桥无统一 health 端点，能拿到
 *         任何 HTTP 响应（含 404）即视为网络可达；连接失败/超时判失败。
 * llm：   GET {base}/models（带 Bearer Key），200 即通；顺带核对
 *         配置的识别模型 id 是否在网关模型列表里（id 写错是最常见故障）。
 *
 * 结果持久化到 `${channelId}.lastTest`，列表接口带回作徽标状态。
 */

const PROBE_TIMEOUT_MS = 8_000
const LLM_TIMEOUT_MS = 15_000

async function probeBridge(): Promise<{ ok: boolean; message: string }> {
  const base = await getChannelValue("bridge.baseUrl")
  if (!base) {
    return { ok: false, message: "未配置桥地址（环境变量 NC_BRIDGE_URL 也未设置）" }
  }
  const checked = await resolveSafeChannelBaseUrl(base, "桥地址")
  if (!checked.ok) {
    return { ok: false, message: checked.error }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
  try {
    const res = await fetch(checked.normalized, {
      signal: controller.signal,
      headers: bridgeAuthHeaders(),
      cache: "no-store",
      redirect: "error",
    })
    return { ok: true, message: `可达（HTTP ${res.status}）` }
  } catch (error) {
    const err = error as Error
    return {
      ok: false,
      message:
        err.name === "AbortError"
          ? `超时（${PROBE_TIMEOUT_MS / 1000}s 内无响应）`
          : "无法连接：" + (err.message || err),
    }
  } finally {
    clearTimeout(timer)
  }
}

async function probeLlm(): Promise<{ ok: boolean; message: string }> {
  const rawBase = await getChannelValue("llm.baseUrl")
  const checked = await resolveSafeChannelBaseUrl(rawBase, "大模型网关地址")
  if (!checked.ok) {
    return { ok: false, message: checked.error }
  }
  const base = checked.normalized
  const apiKey = await getChannelValue("llm.apiKey")
  if (!apiKey) {
    return { ok: false, message: "未配置网关 Key（系统设置 → 外部通道 → 大模型网关）" }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS)
  try {
    const res = await fetch(`${base}/models`, {
      headers: { Authorization: "Bearer " + apiKey },
      signal: controller.signal,
      cache: "no-store",
      redirect: "error",
    })
    if (!res.ok) {
      return { ok: false, message: `网关返回 HTTP ${res.status}（Key 可能无效）` }
    }
    const data = (await res.json()) as { data?: { id?: string }[] }
    const ids = (data.data ?? []).map((item) => String(item.id ?? ""))
    const model = await getChannelValue("llm.visionModel")
    if (model && !ids.includes(model)) {
      return { ok: true, message: `网关可达；但模型 id 不在列表：${model}` }
    }
    return { ok: true, message: "网关可达，Key 有效，识别模型 id 均在网关列表" }
  } catch (error) {
    const err = error as Error
    return {
      ok: false,
      message:
        err.name === "AbortError"
          ? `超时（${LLM_TIMEOUT_MS / 1000}s 内无响应）`
          : "无法连接：" + (err.message || err),
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 })
  }
  if (user.role !== "admin") {
    return NextResponse.json({ ok: false, error: "仅管理员可测试通道" }, { status: 403 })
  }

  let body: { id?: string }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 })
  }

  const id = String(body.id ?? "")
  const result = id === "bridge" ? await probeBridge() : id === "llm" ? await probeLlm() : null
  if (!result) {
    return NextResponse.json({ ok: false, error: "未知通道" }, { status: 400 })
  }

  await setLastTest(id, { ...result, at: new Date().toISOString() })
  return NextResponse.json({ ok: true, test: { ...result, at: new Date().toISOString() } })
}
