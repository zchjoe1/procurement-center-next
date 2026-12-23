import { randomUUID } from "node:crypto"

import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { CERT_PROMPT, fieldsFromAnswer } from "@/lib/cert-ocr"
import { NO_STORE } from "@/lib/http-cache"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const
import { callTextLLM, callVisionLLM, llmKeyMissing } from "@/lib/llm"
import { requireAdmin } from "@/lib/require-admin"

/**
 * 供应商资质 OCR 识别（管理员专属，异步任务制）。
 *
 * POST { mode:"image", dataUrl } 图片 → callVisionLLM(dataUrl, CERT_PROMPT)
 *      { mode:"text", text }     PDF 文字层 → callTextLLM(CERT_PROMPT, text)
 * GET  ?taskId=… 轮询结果。
 *
 * ⛔ 只识别、不写库：返回归一化字段供前端预览，用户确认后再走 POST /docs 写库。
 * ⛔ 最简版：图片直接送模型（不做方向纠正），PDF 只走文字层（扫描件不渲染）。
 * ⛔ 异步任务制照 standards/extract——视觉识别 15~109s，同步 HTTP 会被反代 502 掐断。
 */
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type OcrTask = {
  status: "running" | "done" | "error"
  userId: number
  supplierId: number
  startedAt: number
  finishedAt?: number
  fields?: ReturnType<typeof fieldsFromAnswer>
  raw?: string
  method?: string
  code?: string
  message?: string
}

const TASKS = new Map<string, OcrTask>()
const TTL = 10 * 60 * 1000
const MAX_TASKS = 200
const MAX_TEXT = 200_000
const MAX_DATAURL = 14 * 1024 * 1024 // ≈10MB 原图 base64 后量级

function prune() {
  const now = Date.now()
  for (const [k, v] of TASKS) {
    if (now - (v.finishedAt || v.startedAt) > TTL) TASKS.delete(k)
  }
  while (TASKS.size > MAX_TASKS) {
    const oldest = [...TASKS.entries()].sort(
      (a, b) => a[1].startedAt - b[1].startedAt
    )[0]
    if (!oldest) break
    TASKS.delete(oldest[0])
  }
}

function finish(taskId: string, patch: Partial<OcrTask>) {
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

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // 权限：未登录 401、非 admin 403（不让 viewer 白嫖模型额度）。
  const denied = await requireAdmin(request)
  if (denied) return denied
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 })
  }

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ ok: false, error: "供应商 id 不合法" }, { status: 400 })
  }

  let body: { mode?: string; dataUrl?: string; text?: string }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 })
  }
  if (await llmKeyMissing()) {
    return NextResponse.json(
      { ok: false, error: "未配置大模型网关 Key（系统设置 → 外部通道，或环境变量 LLM_API_KEY），无法识别" },
      { status: 400 }
    )
  }

  const mode = body.mode === "text" ? "text" : body.mode === "image" ? "image" : null
  if (!mode) {
    return NextResponse.json({ ok: false, error: "mode 必须是 image 或 text" }, { status: 400 })
  }
  if (mode === "image") {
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
  TASKS.set(taskId, {
    status: "running",
    userId: user.id,
    supplierId: id,
    startedAt: Date.now(),
  })
  prune()

  void (async () => {
    try {
      const res =
        mode === "image"
          ? await callVisionLLM(body.dataUrl as string, CERT_PROMPT)
          : await callTextLLM(CERT_PROMPT + "\n\n请按上面的 JSON 数组格式输出识别结果。", (body.text || "").trim())
      if (!res.ok || !res.answer) {
        finish(taskId, {
          status: "error",
          code: "LLM_CALL_FAILED",
          message: "识别失败：模型调用出错 —— " + (res.message || "未知错误"),
        })
        return
      }
      const fields = fieldsFromAnswer(res.answer)
      if (!fields.length || !fields[0].supplier) {
        finish(taskId, {
          status: "error",
          code: "NO_FIELDS",
          message: "识别失败：未能从文件中解析出供应商名称或有效字段。请确认文件清晰、内容为其证书。",
          raw: res.answer,
        })
        return
      }
      finish(taskId, { status: "done", fields, raw: res.answer, method: mode })
    } catch (e) {
      finish(taskId, { status: "error", code: "EXCEPTION", message: "识别异常：" + ((e as Error).message || e) })
    }
  })()

  return NextResponse.json({ ok: true, taskId }, { headers: NO_STORE_HEADERS })
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "未登录" },
      { status: 401, headers: NO_STORE_HEADERS }
    )
  }

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json(
      { ok: false, error: "供应商 id 不合法" },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }

  const taskId = request.nextUrl.searchParams.get("taskId") || ""
  const task = TASKS.get(taskId)
  if (!task || task.userId !== user.id || task.supplierId !== id) {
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
