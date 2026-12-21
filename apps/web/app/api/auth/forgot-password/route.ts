import { NextRequest, NextResponse } from "next/server"

import { createResetRequest } from "@/lib/password-reset"

/**
 * 忘记密码：提交用户名 → 记一条待管理员处理的申请。
 * ⛔ 无论账号是否存在都返回同一句提示，避免账号枚举；不记录任何密码信息。
 */
export async function POST(request: NextRequest) {
  let body: { username?: string }
  try {
    body = (await request.json()) as { username?: string }
  } catch {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 })
  }
  const username = String(body?.username ?? "").trim()
  if (!username) {
    return NextResponse.json({ ok: false, error: "请输入用户名" }, { status: 400 })
  }
  if (username.length > 64) {
    return NextResponse.json({ ok: false, error: "用户名过长" }, { status: 400 })
  }

  try {
    await createResetRequest(username)
  } catch (error) {
    console.error("提交密码重置申请失败", error)
    return NextResponse.json({ ok: false, error: "提交失败，请稍后重试" }, { status: 500 })
  }
  return NextResponse.json({
    ok: true,
    message: "如果账号存在且可用，已提交重置申请。请等管理员重置密码后用新密码登录。",
  })
}
