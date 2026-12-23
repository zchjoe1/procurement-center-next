import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { NO_STORE } from "@/lib/http-cache"
import { LIST_LIMITS } from "@/lib/query-limits"

/** 管理员用户列表：?status=pending 只取待审批，其余取全部。 */
export const dynamic = "force-dynamic"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const

export async function GET(request: NextRequest) {
  try {
    const actor = await getSessionUser(
      tokenFromCookie(request.headers.get("cookie"))
    )
    if (!actor || actor.role !== "admin") {
      return NextResponse.json(
        { ok: false, error: "需要管理员权限" },
        { status: 403, headers: NO_STORE_HEADERS }
      )
    }

    const status = new URL(request.url).searchParams.get("status")
    const users = await prisma.user.findMany({
      where: status === "pending" ? { status: "pending" } : undefined,
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        status: true,
        lastLoginAt: true,
        lastLoginIp: true,
        ncPerson: true,
        email: true,
        createdAt: true,
      },
      orderBy: { id: "asc" },
      take: LIST_LIMITS.adminUsers,
    })
    return NextResponse.json({ ok: true, users }, { headers: NO_STORE_HEADERS })
  } catch (error) {
    console.error("用户查询失败", error)
    return NextResponse.json(
      { ok: false, error: "查询失败，请稍后重试" },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
