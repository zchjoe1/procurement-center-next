import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { requireAdmin } from "@/lib/require-admin"
import {
  CHANNEL_KEYS,
  ChannelKey,
  clearChannelKeys,
  getChannel,
  getLastTest,
  isMaskedValue,
  maskSecret,
  SECRET_KEYS,
  setChannelValue,
} from "@/lib/channel-config"
import {
  normalizeComparableBaseUrl,
  resolveSafeChannelBaseUrl,
} from "@/lib/channel-url-guard"
import { NO_STORE } from "@/lib/http-cache"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const

/**
 * 外部通道配置（系统设置页「外部通道」板块）。
 *
 * GET：登录即可读。三个通道行（桥 / 网关 / 识别模型）的字段、来源
 *      （库内覆盖/环境变量/默认）、配置完整度与最近探活结果；
 *      机密字段（网关 Key）只回脱敏值。
 * PUT：仅管理员。批量保存字段覆盖值；脱敏占位串原样提交会被拒收，
 *      空串表示清除该覆盖（退回环境变量/默认值）。
 *
 * 通道运行时读取见 lib/channel-config.ts 与 nc-bridge/quality-bridge/llm 三处。
 */

interface FieldDef {
  key: ChannelKey
  label: string
  secret?: boolean
  placeholder?: string
}

interface RowDef {
  id: string
  /** 探活结果持久化键前缀（对应 /api/settings/channels/test 写入的 `${testId}.lastTest`）。 */
  testId: string
  name: string
  description: string
  fields: FieldDef[]
  /** 配置完整度判据：这些键解析值都非空即视为已配置。 */
  required: ChannelKey[]
}

const ROW_DEFS: RowDef[] = [
  {
    id: "bridge",
    testId: "bridge",
    name: "NC/LIMS 数据桥",
    description: "现存量、合同发票、质量检测三类同步共用的只读桥地址。",
    fields: [
      {
        key: "bridge.baseUrl",
        label: "桥地址",
        placeholder: "http://…:18080",
      },
    ],
    required: ["bridge.baseUrl"],
  },
  {
    id: "llm-gateway",
    testId: "llm",
    name: "大模型网关",
    description: "标准识别走 New API 网关（OpenAI 兼容），地址与 Key 在此配置。",
    fields: [
      { key: "llm.baseUrl", label: "网关地址", placeholder: "http://…:3002/v1" },
      { key: "llm.apiKey", label: "网关 Key", secret: true, placeholder: "留空保持不变" },
    ],
    required: ["llm.baseUrl", "llm.apiKey"],
  },
  {
    id: "llm-models",
    testId: "llm",
    name: "识别模型",
    description: "图片与文本共用同一个识别模型，须支持图片输入；模型 id 须与网关 /v1/models 返回一致。",
    fields: [
      { key: "llm.visionModel", label: "识别模型", placeholder: "mimo-v2.6-pro" },
    ],
    required: ["llm.visionModel"],
  },
]

export async function GET(request: NextRequest) {
  // ⛔ 系统设置仅管理员可读：通道配置即便 Key 已脱敏，也不该对普通用户开放。
  const denied = await requireAdmin(request)
  if (denied) return denied

  const values = new Map<ChannelKey, Awaited<ReturnType<typeof getChannel>>>()
  for (const key of CHANNEL_KEYS) {
    values.set(key, await getChannel(key))
  }

  return NextResponse.json(
    {
      ok: true,
      rows: await Promise.all(
        ROW_DEFS.map(async (def) => ({
          id: def.id,
          name: def.name,
          description: def.description,
          fields: def.fields.map((field) => {
            const resolved = values.get(field.key)!
            return {
              key: field.key,
              label: field.label,
              secret: Boolean(field.secret),
              placeholder: field.placeholder ?? "",
              source: resolved.source,
              // 机密只回脱敏值，原值不出网关。
              value: field.secret ? maskSecret(resolved.value) : resolved.value,
              masked: Boolean(field.secret) && resolved.value.length > 0,
            }
          }),
          configured: def.required.every((key) => (values.get(key)?.value ?? "") !== ""),
          lastTest: await getLastTest(def.testId),
        }))
      ),
    },
    { headers: NO_STORE_HEADERS }
  )
}

const URL_LABELS: Partial<Record<ChannelKey, string>> = {
  "bridge.baseUrl": "桥地址",
  "llm.baseUrl": "大模型网关地址",
}

const DEFAULT_LLM_BASE_URL = "http://127.0.0.1:3002/v1"

export async function PUT(request: NextRequest) {
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401, headers: NO_STORE_HEADERS })
  }
  if (user.role !== "admin") {
    return NextResponse.json({ ok: false, error: "仅管理员可修改通道配置" }, { status: 403, headers: NO_STORE_HEADERS })
  }

  let body: { updates?: { key?: string; value?: string }[] }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400, headers: NO_STORE_HEADERS })
  }

  const updates = Array.isArray(body.updates) ? body.updates : []
  const validated: { key: ChannelKey; value: string }[] = []
  for (const item of updates) {
    const key = CHANNEL_KEYS.find((candidate) => candidate === item.key)
    if (!key) {
      return NextResponse.json({ ok: false, error: `未知配置项：${item.key}` }, { status: 400, headers: NO_STORE_HEADERS })
    }
    const value = String(item.value ?? "")
    if (SECRET_KEYS.includes(key) && isMaskedValue(value)) {
      return NextResponse.json(
        { ok: false, error: `${key} 是脱敏显示值，不能原样保存；请输入真实 Key 或留空` },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    const urlLabel = URL_LABELS[key]
    if (urlLabel && value.trim()) {
      const checked = await resolveSafeChannelBaseUrl(value, urlLabel, {
        allowUnresolved: true,
      })
      if (!checked.ok) {
        return NextResponse.json({ ok: false, error: checked.error }, { status: 400, headers: NO_STORE_HEADERS })
      }
    }
    validated.push({ key, value })
  }

  // 防 Key 外发：修改 llm.baseUrl 时，若存在已配置的 llm.apiKey（含库内覆盖与环境变量），
  // 必须同时提交新的 llm.apiKey，防止把原有 Key 随探活/模型请求发往新地址。
  const llmBaseUpdates = validated.filter((item) => item.key === "llm.baseUrl")
  if (llmBaseUpdates.length > 0) {
    const nextRawBaseUrl = llmBaseUpdates[llmBaseUpdates.length - 1].value.trim()
    const currentBaseUrl = (await getChannel("llm.baseUrl")).value
    const nextEffectiveBaseUrl =
      nextRawBaseUrl || (process.env.LLM_BASE_URL ?? "").trim() || DEFAULT_LLM_BASE_URL
    const baseUrlChanged =
      normalizeComparableBaseUrl(nextEffectiveBaseUrl) !==
      normalizeComparableBaseUrl(currentBaseUrl)

    if (baseUrlChanged) {
      const apiKeyUpdates = validated.filter((item) => item.key === "llm.apiKey")
      const lastApiKeyUpdate = apiKeyUpdates[apiKeyUpdates.length - 1]
      const hasNewApiKey = Boolean(lastApiKeyUpdate && lastApiKeyUpdate.value.trim() !== "")
      if (!hasNewApiKey) {
        const remainingKey =
          lastApiKeyUpdate !== undefined
            ? (process.env.LLM_API_KEY ?? "").trim()
            : (await getChannel("llm.apiKey")).value
        if (remainingKey) {
          return NextResponse.json(
            {
              ok: false,
              error: "修改大模型网关地址时，为防止已存 Key 外发至新地址，请同时重新填写网关 Key",
            },
            { status: 400, headers: NO_STORE_HEADERS }
          )
        }
      }
    }
  }

  const saved: string[] = []
  const cleared: string[] = []
  for (const { key, value } of validated) {
    await setChannelValue(key, value)
    if (value.trim()) saved.push(key)
    else cleared.push(key)
  }

  return NextResponse.json({ ok: true, saved, cleared }, { headers: NO_STORE_HEADERS })
}

/** 恢复默认：删一组键的库内覆盖（含该通道的探活记录），退回环境变量/默认值。 */
export async function DELETE(request: NextRequest) {
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401, headers: NO_STORE_HEADERS })
  }
  if (user.role !== "admin") {
    return NextResponse.json({ ok: false, error: "仅管理员可修改通道配置" }, { status: 403, headers: NO_STORE_HEADERS })
  }

  let body: { keys?: string[] }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400, headers: NO_STORE_HEADERS })
  }
  const keys = Array.isArray(body.keys) ? body.keys : []
  const allowed = keys.filter(
    (key): key is ChannelKey | `${string}.lastTest` =>
      (CHANNEL_KEYS as readonly string[]).includes(key) || key.endsWith(".lastTest")
  )
  if (allowed.length === 0) {
    return NextResponse.json({ ok: false, error: "未指定要恢复的配置项" }, { status: 400, headers: NO_STORE_HEADERS })
  }
  // 恢复 llm.baseUrl 默认时连带清除库内 llm.apiKey，避免自定义地址的 Key 发往回退地址。
  const toClear: (ChannelKey | `${string}.lastTest`)[] =
    allowed.includes("llm.baseUrl") && !allowed.includes("llm.apiKey")
      ? [...allowed, "llm.apiKey"]
      : allowed
  await clearChannelKeys(toClear)
  return NextResponse.json({ ok: true, cleared: toClear }, { headers: NO_STORE_HEADERS })
}
