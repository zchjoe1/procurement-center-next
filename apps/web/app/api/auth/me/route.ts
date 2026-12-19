import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"

/**
 * 会话校验：proxy（中间件）每跳一次业务页都调这里，必须便宜。
 * role 供 proxy 做管理页闸门、app shell 按角色过滤导航；未登录不带该字段。
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(
      tokenFromCookie(request.headers.get("cookie"))
    )
    if (!user) return NextResponse.json({ ok: false })
    return NextResponse.json({ ok: true, role: user.role })
  } catch {
    // 库临时不可读时按未登录处理，宁可多登一次也不放行。
    return NextResponse.json({ ok: false }, { status: 503 })
  }
}
