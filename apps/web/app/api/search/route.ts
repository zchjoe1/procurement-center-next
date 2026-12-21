import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { searchAll } from "@/lib/search"

export const dynamic = "force-dynamic"

/** 全局搜索：登录可用；?q= 关键词，返回按业务域分组的结果。 */
export async function GET(request: NextRequest) {
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 })
  }
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 60)
  if (!q) {
    return NextResponse.json({ ok: true, groups: [] })
  }
  try {
    const groups = await searchAll(q, { isAdmin: user.role === "admin" })
    return NextResponse.json({ ok: true, groups })
  } catch (error) {
    console.error("全局搜索失败", error)
    return NextResponse.json({ ok: false, error: "搜索失败，请稍后重试" }, { status: 500 })
  }
}
