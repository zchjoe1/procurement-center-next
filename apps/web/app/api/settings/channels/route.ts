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
  name: string
  description: string
  fields: FieldDef[]
  /** 配置完整度判据：这些键解析值都非空即视为已配置。 */
  required: ChannelKey[]
}

const ROW_DEFS: RowDef[] = [
  {
    id: "bridge",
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
    name: "识别模型",
    description: "模型 id 须与网关 /v1/models 返回一致；视觉识别图片，文本解析 PDF 全文。",
    fields: [
      { key: "llm.visionModel", label: "视觉模型", placeholder: "mimo-v2.6-pro" },
      { key: "llm.textModel", label: "文本模型", placeholder: "deepseek-v4.1-flash" },
    ],
    required: ["llm.visionModel", "llm.textModel"],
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

  return NextResponse.json({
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
        lastTest: await getLastTest(def.id),
      }))
    ),
  })
}

export async function PUT(request: NextRequest) {
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 })
  }
  if (user.role !== "admin") {
    return NextResponse.json({ ok: false, error: "仅管理员可修改通道配置" }, { status: 403 })
  }

  let body: { updates?: { key?: string; value?: string }[] }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 })
  }

  const updates = Array.isArray(body.updates) ? body.updates : []
  const saved: string[] = []
  const cleared: string[] = []
  for (const item of updates) {
    const key = CHANNEL_KEYS.find((candidate) => candidate === item.key)
    if (!key) {
      return NextResponse.json({ ok: false, error: `未知配置项：${item.key}` }, { status: 400 })
    }
    const value = String(item.value ?? "")
    if (SECRET_KEYS.includes(key) && isMaskedValue(value)) {
      return NextResponse.json(
        { ok: false, error: `${key} 是脱敏显示值，不能原样保存；请输入真实 Key 或留空` },
        { status: 400 }
      )
    }
    await setChannelValue(key, value)
    if (value.trim()) saved.push(key)
    else cleared.push(key)
  }

  return NextResponse.json({ ok: true, saved, cleared })
}

/** 恢复默认：删一组键的库内覆盖（含该通道的探活记录），退回环境变量/默认值。 */
export async function DELETE(request: NextRequest) {
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 })
  }
  if (user.role !== "admin") {
    return NextResponse.json({ ok: false, error: "仅管理员可修改通道配置" }, { status: 403 })
  }

  let body: { keys?: string[] }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 })
  }
  const keys = Array.isArray(body.keys) ? body.keys : []
  const allowed = keys.filter(
    (key): key is ChannelKey | `${string}.lastTest` =>
      (CHANNEL_KEYS as readonly string[]).includes(key) || key.endsWith(".lastTest")
  )
  if (allowed.length === 0) {
    return NextResponse.json({ ok: false, error: "未指定要恢复的配置项" }, { status: 400 })
  }
  await clearChannelKeys(allowed)
  return NextResponse.json({ ok: true, cleared: allowed })
}
