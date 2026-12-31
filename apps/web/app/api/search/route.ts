import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { NO_STORE } from "@/lib/http-cache"
import { searchAll } from "@/lib/search"

export const dynamic = "force-dynamic"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const

/** 全局搜索：登录可用；?q= 关键词，返回按业务域分组的结果。 */
export async function GET(request: NextRequest) {
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "未登录" },
      { status: 401, headers: NO_STORE_HEADERS }
    )
  }
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 60)
  if (!q) {
    return NextResponse.json({ ok: true, groups: [] }, { headers: NO_STORE_HEADERS })
  }
  try {
    const groups = await searchAll(q, {
      isAdmin: user.role === "admin",
      ncPerson: user.ncPerson,
    })
    return NextResponse.json({ ok: true, groups }, { headers: NO_STORE_HEADERS })
  } catch (error) {
    console.error("全局搜索失败", error)
    return NextResponse.json(
      { ok: false, error: "搜索失败，请稍后重试" },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
