import { NextRequest, NextResponse } from "next/server"

import { NO_STORE } from "@/lib/http-cache"
import { requireAdmin } from "@/lib/require-admin"
import { getScheduler } from "@/lib/scheduler"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const

/**
 * 手动补跑一个定时任务（系统设置页「后台调度」板块的「立即运行」）。
 *
 * 仅管理员。调度器单例不存在（SCHEDULER_ENABLED=0）时返回 503；
 * 同一任务正在跑时返回 409（防重，避免叠着打外部桥）。
 * 结果照常写 job_state，页面重新 GET /api/scheduler 即可看到状态与错误。
 */
export async function POST(request: NextRequest) {
  const denied = await requireAdmin(request)
  if (denied) return denied

  let body: { name?: string }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json(
      { ok: false, error: "请求格式错误" },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
  const name = String(body.name ?? "")
  if (!name) {
    return NextResponse.json(
      { ok: false, error: "缺少任务名" },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }

  const scheduler = getScheduler()
  if (!scheduler) {
    return NextResponse.json(
      { ok: false, error: "调度器未运行，无法手动补跑" },
      { status: 503, headers: NO_STORE_HEADERS }
    )
  }

  const result = await scheduler.runNow(name)
  if (result.notFound) {
    return NextResponse.json(
      { ok: false, error: "未知任务" },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
  if (result.running) {
    return NextResponse.json(
      { ok: false, running: true, error: result.message },
      { status: 409, headers: NO_STORE_HEADERS }
    )
  }
  return NextResponse.json(
    {
      ok: result.ok,
      message: result.message,
      ...(result.ok ? {} : { error: result.message }),
    },
    { headers: NO_STORE_HEADERS }
  )
}
