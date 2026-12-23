import { NextRequest, NextResponse } from "next/server"

import { clientIp } from "@/lib/client-ip"
import { NO_STORE } from "@/lib/http-cache"
import { createResetRequest } from "@/lib/password-reset"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const

/**
 * 忘记密码：提交用户名 → 记一条待管理员处理的申请。
 * ⛔ 无论账号是否存在都返回同一句提示，避免账号枚举；不记录任何密码信息。
 * 性能复审 N4：按 IP + 用户名做 1 分钟窗口限流，挡住反复提交刷查询。
 */
const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 5
const MAX_KEYS = 500
const attempts = new Map<string, number[]>()

/** 返回 true 表示本分钟已超过窗口上限。 */
function overLimit(key: string, now = Date.now()): boolean {
  const recent = (attempts.get(key) ?? []).filter((at) => now - at < WINDOW_MS)
  if (recent.length >= MAX_PER_WINDOW) {
    attempts.set(key, recent)
    return true
  }
  recent.push(now)
  attempts.set(key, recent)
  if (attempts.size > MAX_KEYS) {
    const oldest = [...attempts.entries()].sort((a, b) => (a[1][0] ?? 0) - (b[1][0] ?? 0))[0]
    if (oldest) attempts.delete(oldest[0])
  }
  return false
}

export async function POST(request: NextRequest) {
  let body: { username?: string }
  try {
    body = (await request.json()) as { username?: string }
  } catch {
    return NextResponse.json(
      { ok: false, error: "请求格式错误" },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
  const username = String(body?.username ?? "").trim()
  if (!username) {
    return NextResponse.json(
      { ok: false, error: "请输入用户名" },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
  if (username.length > 64) {
    return NextResponse.json(
      { ok: false, error: "用户名过长" },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }
  if (overLimit(`${clientIp(request)}:${username.toLowerCase()}`)) {
    return NextResponse.json(
      { ok: false, error: "请求过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": "60", "Cache-Control": NO_STORE } }
    )
  }

  try {
    await createResetRequest(username)
  } catch (error) {
    console.error("提交密码重置申请失败", error)
    return NextResponse.json(
      { ok: false, error: "提交失败，请稍后重试" },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
  return NextResponse.json(
    {
      ok: true,
      message: "如果账号存在且可用，已提交重置申请。请等管理员重置密码后用新密码登录。",
    },
    { headers: NO_STORE_HEADERS }
  )
}
