import { randomUUID } from "node:crypto"

import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { NO_STORE } from "@/lib/http-cache"
import { callTextLLM, callVisionLLM, llmKeyMissing } from "@/lib/llm"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const
import { requireAdmin } from "@/lib/require-admin"
import { parseDocxStandard } from "@/lib/docx-parse"
import { finalizeStandardFields, parseVisionStandard, VISION_STANDARD_PROMPT, visionStructValid } from "@/lib/std-extract"

/**
 * 标准文件自动识别（选完文件后自动填表）。
 *
 * 自老栈 routes/standards.js /api/standards/extract 移植：异步任务制，
 * 立即返回 taskId，后台调模型（视觉 15~109s+），前端轮询状态端点取结果。
 * 避免反代因识别耗时过长 502 掐断连接。
 *
 * 入参（JSON）：{ mode: "image", dataUrl } 图片（data:image/...;base64,...）
 *           或 { mode: "text", text }    PDF 抽取出的全文文本（前端 pdfjs 抽取）
 *           或 { mode: "docx", dataUrl } DOCX 原件（确定性表格解析，不调模型）
 */

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type ExtractTask = {
  status: "running" | "done" | "error"
  userId: number
  startedAt: number
  finishedAt?: number
  fields?: Record<string, string>
  raw?: string
  method?: string
  code?: string
  message?: string
}

// 单实例内存任务表：TTL 10 分钟 + 容量上限（老栈同口径，写入后清理保证严格上限）
const TASKS = new Map<string, ExtractTask>()
const TTL = 10 * 60 * 1000
const MAX_TASKS = 200

function prune() {
  const now = Date.now()
  for (const [k, v] of TASKS) {
    if (now - (v.finishedAt || v.startedAt) > TTL) TASKS.delete(k)
  }
  while (TASKS.size > MAX_TASKS) {
    const oldest = [...TASKS.entries()].sort((a, b) => a[1].startedAt - b[1].startedAt)[0]
    if (!oldest) break
    TASKS.delete(oldest[0])
  }
}

function finish(taskId: string, patch: Partial<ExtractTask>) {
  const prev = TASKS.get(taskId)
  if (!prev) return
  TASKS.set(taskId, {
    ...prev,
    ...patch,
    status: patch.status || "done",
    finishedAt: Date.now(),
  })
  prune()
}

const MAX_TEXT = 200_000
const MAX_DATAURL = 14 * 1024 * 1024 // ≈10MB 原图 base64 后的量级

export async function POST(request: NextRequest) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 })
  }
  let body: { mode?: string; dataUrl?: string; text?: string }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 })
  }

  const mode =
    body.mode === "text" ? "text" : body.mode === "image" ? "image" : body.mode === "docx" ? "docx" : null
  if (!mode) {
    return NextResponse.json({ ok: false, error: "mode 必须是 image、text 或 docx" }, { status: 400 })
  }
  if (mode !== "docx" && (await llmKeyMissing())) {
    return NextResponse.json({ ok: false, error: "未配置大模型网关 Key（系统设置 → 外部通道），无法自动识别" }, { status: 400 })
  }
  if (mode === "docx") {
    const url = body.dataUrl || ""
    if (!/^data:[^;,]*;base64,/.test(url) || url.length > MAX_DATAURL) {
      return NextResponse.json({ ok: false, error: "DOCX 格式或大小不符合要求" }, { status: 400 })
    }
  } else if (mode === "image") {
    const url = body.dataUrl || ""
    if (!/^data:image\/(png|jpe?g|gif|webp|bmp);base64,/.test(url) || url.length > MAX_DATAURL) {
      return NextResponse.json({ ok: false, error: "图片格式或大小不符合要求" }, { status: 400 })
    }
  } else {
    const text = (body.text || "").trim()
    if (!text || text.length < 30) {
      return NextResponse.json({ ok: false, error: "PDF 文本内容过少，请改用图片识别" }, { status: 400 })
    }
    if (text.length > MAX_TEXT) {
      return NextResponse.json({ ok: false, error: "PDF 文本过长" }, { status: 400 })
    }
  }

  const taskId = randomUUID()
  TASKS.set(taskId, { status: "running", userId: user.id, startedAt: Date.now() })
  prune()

  void (async () => {
    try {
      if (mode === "docx") {
        const buf = Buffer.from(String(body.dataUrl || "").split(",")[1] || "", "base64")
        const parsed = parseDocxStandard(buf)
        if (!parsed) {
          finish(taskId, {
            status: "error",
            code: "NO_FIELDS",
            message: "DOCX 解析失败：未找到标准号或化学成分表（仅支持含表格的 .docx 原件）",
          })
          return
        }
        finish(taskId, {
          status: "done",
          fields: {
            standard_no: parsed.standard_no,
            material_name: parsed.material_name,
            category: parsed.category,
            replaces: parsed.replaces,
            applicable_scope: parsed.applicable_scope,
            remark: parsed.remark,
            chem_composition: parsed.chem_composition,
            dimension: parsed.dimension,
          },
          raw: parsed.raw,
          method: "docx",
        })
        return
      }
      const res =
        mode === "image"
          ? await callVisionLLM(body.dataUrl as string, VISION_STANDARD_PROMPT)
          : await callTextLLM(TEXT_STANDARD_PROMPT, (body.text || "").trim())
      if (!res.ok || !res.answer) {
        finish(taskId, { status: "error", code: "LLM_CALL_FAILED", message: "识别失败：模型调用出错 —— " + (res.message || "未知错误") })
        return
      }
      const vf = parseVisionStandard(res.answer)
      if (!vf || !visionStructValid(vf)) {
        finish(taskId, {
          status: "error",
          code: "NO_FIELDS",
          message: "识别失败：模型已返回内容，但未能解析出有效标准字段（缺少物料名称/标准号，或成分、颗粒度表中无数据行）。请确认文件清晰、文字可辨。",
        })
        return
      }
      finish(taskId, {
        status: "done",
        fields: finalizeStandardFields(vf),
        raw: res.answer,
        method: mode,
      })
    } catch (e) {
      finish(taskId, { status: "error", code: "EXCEPTION", message: "识别异常：" + ((e as Error).message || e) })
    }
  })()

  return NextResponse.json({ ok: true, taskId }, { headers: NO_STORE_HEADERS })
}

export async function GET(request: NextRequest) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "未登录" },
      { status: 401, headers: NO_STORE_HEADERS }
    )
  }
  const taskId = request.nextUrl.searchParams.get("taskId") || ""
  const task = TASKS.get(taskId)
  if (!task || task.userId !== user.id) {
    return NextResponse.json(
      { ok: false, error: "任务不存在或已过期" },
      { status: 404, headers: NO_STORE_HEADERS }
    )
  }
  return NextResponse.json(
    {
      ok: true,
      status: task.status,
      fields: task.fields,
      raw: task.raw,
      method: task.method,
      code: task.code,
      message: task.message,
    },
    { headers: NO_STORE_HEADERS }
  )
}

/** PDF 全文解析提示词：JSON 字段定义与视觉提示词一致（共用 parseVisionStandard）。 */
const TEXT_STANDARD_PROMPT = `你是原材料采购标准识别助手。请阅读以下标准文件全文文本（四川大西洋《焊接材料用原材料》系列），只输出一个 JSON 对象，不要有任何额外说明文字，也不要用代码块包裹（直接以 { 开头、} 结尾）。

JSON 字段定义如下，请严格按此结构输出：
{
  "standard_no": "标准号，如 Q/DGS B 201-2025；暂行技术条件类可能没有 Q/DGS 编号，以其发文字号为标准号（如 技原2026-62）；没有则空字符串",
  "material_name": "物料名称，照抄标题原文（含「(药)」等后缀），如 大理石、萤石、白刚玉",
  "category": "仅取 焊条 或 药芯焊丝（物料名带「(药)」后缀或内容明确为药芯焊丝用料时取 药芯焊丝，否则取 焊条）",
  "replaces": "被代替的标准号，没有则空字符串",
  "effective_date": "执行日期，格式 YYYY-MM-DD，没有则空字符串",
  "applicable_scope": "适用范围，没有则空字符串",
  "color_impurity": "颜色及杂质控制要求，没有则空字符串",
  "remark": "除已单列字段外的其他关键说明（试验方法要点、验收要点），没有则空字符串",
  "mechanical": "力学性能，没有则空字符串",
  "other_indicators": [{"name":"失重率","cond":"100℃×1h≤3%"}],
  "chem_composition": [{"grade":"牌号，仅一个牌号且即物料本身可留空","CaF2":"≥92.0","SiO2":"≤5.0"}],
  "particle_size": [{"grade":"牌号如 大理石(粗)","-30目":"≥100","-40目":"≥70"}]
}

要求：
- 数值原样照抄比较符（≥ ≤ < > 等）和数字，不要改写、不要推断、不要臆造不存在的数据。
- 化学/颗粒度每个对象里，除 grade 外的键集合与顺序在所有行之间必须完全一致。
- 没有化学成分时 chem_composition 给空数组 []；没有颗粒度时 particle_size 给空数组 []。
- 单一物料不要拆成多行牌号。指标按季节/月份/地区分档时用多列表示（列名加分档说明，如 "-200目（1～8月）"），每个单元格只放一个取值。
- 若某单元格数值看不清或无法确认，请在数值前加 "?" 前缀，切勿臆造。`
