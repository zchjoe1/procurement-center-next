import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { prisma } from "@/lib/db"

/** 当前登录账号信息，个人资料 tab 展示 + 自助绑定工号/邮箱。 */
export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
    if (!user) {
      return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 })
    }
    return NextResponse.json({ ok: true, user })
  } catch {
    return NextResponse.json({ ok: false, error: "库暂时不可读" }, { status: 503 })
  }
}

/**
 * 个人自助绑定：只允许改自己的 ncPerson（NC 工号）与 email（联系邮箱）。
 * 角色 / 状态 / 用户名等仍由管理员在用户管理中维护，这里不接受。
 * 工号只写入 users.nc_person，当前不改变任何数据可见范围（轻量恢复 A 档口径）。
 */
export async function PATCH(request: NextRequest) {
  try {
    const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
    if (!user) {
      return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 })
    }
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 })
    }
    const input = (body ?? {}) as Record<string, unknown>
    const data: { ncPerson?: string; email?: string } = {}

    if (typeof input.ncPerson === "string") {
      const value = input.ncPerson.trim()
      if (value && !/^[A-Za-z0-9_-]{1,32}$/.test(value)) {
        return NextResponse.json(
          { ok: false, error: "工号格式不正确（1–32 位字母、数字、下划线或短横线）" },
          { status: 400 }
        )
      }
      data.ncPerson = value
    }
    if (typeof input.email === "string") {
      const value = input.email.trim()
      if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        return NextResponse.json({ ok: false, error: "邮箱格式不正确" }, { status: 400 })
      }
      data.email = value.slice(0, 120)
    }
    if (!Object.keys(data).length) {
      return NextResponse.json({ ok: false, error: "没有可更新的字段" }, { status: 400 })
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data,
      select: { ncPerson: true, email: true },
    })
    return NextResponse.json({ ok: true, user: updated })
  } catch (error) {
    console.error("更新个人资料失败", error)
    return NextResponse.json({ ok: false, error: "更新失败，请稍后重试" }, { status: 500 })
  }
}
