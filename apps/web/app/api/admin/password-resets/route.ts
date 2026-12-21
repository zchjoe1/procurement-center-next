import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { dismissResetRequest, listPendingResetRequests } from "@/lib/password-reset"

export const dynamic = "force-dynamic"

function writesEnabled(): boolean {
  return /^(1|true|yes|on)$/i.test(process.env.ALLOW_USER_WRITES ?? "")
}

async function requireAdmin(request: NextRequest) {
  const actor = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!actor || actor.role !== "admin") return null
  return actor
}

/** 管理员：待处理的忘记密码申请列表（用户管理页提示条用）。 */
export async function GET(request: NextRequest) {
  if (!(await requireAdmin(request))) {
    return NextResponse.json({ ok: false, error: "需要管理员权限" }, { status: 403 })
  }
  try {
    const requests = await listPendingResetRequests()
    return NextResponse.json({ ok: true, requests })
  } catch (error) {
    console.error("读取密码重置申请失败", error)
    return NextResponse.json({ ok: false, error: "读取失败，请稍后重试" }, { status: 500 })
  }
}

/** 管理员：忽略（删除）一条待处理申请。 */
export async function DELETE(request: NextRequest) {
  if (!(await requireAdmin(request))) {
    return NextResponse.json({ ok: false, error: "需要管理员权限" }, { status: 403 })
  }
  if (!writesEnabled()) {
    return NextResponse.json({ ok: false, error: "用户管理功能尚未开启" }, { status: 503 })
  }
  const id = Number(new URL(request.url).searchParams.get("id") || 0)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ ok: false, error: "申请 id 不合法" }, { status: 400 })
  }
  try {
    await dismissResetRequest(id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("忽略密码重置申请失败", error)
    return NextResponse.json({ ok: false, error: "操作失败，请稍后重试" }, { status: 500 })
  }
}
