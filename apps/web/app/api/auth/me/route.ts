import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { NO_STORE } from "@/lib/http-cache"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const

/**
 * 会话校验：proxy（中间件）每跳一次业务页都调这里，必须便宜。
 * role 供 proxy 做管理页闸门、app shell 按角色过滤导航；未登录不带该字段。
 * name / username 供 proxy 透传给 layout，侧栏账号区显示真实登录者。
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(
      tokenFromCookie(request.headers.get("cookie"))
    )
    if (!user) return NextResponse.json({ ok: false }, { headers: NO_STORE_HEADERS })
    return NextResponse.json(
      {
        ok: true,
        userId: user.id,
        role: user.role,
        name: user.name,
        username: user.username,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch {
    // 库临时不可读时按未登录处理，宁可多登一次也不放行。
    return NextResponse.json({ ok: false }, { status: 503, headers: NO_STORE_HEADERS })
  }
}
