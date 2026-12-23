import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { NO_STORE } from "@/lib/http-cache"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const

/** 当前登录账号信息，个人资料 tab 展示 + 自助绑定工号/邮箱。 */
export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "未登录" },
        { status: 401, headers: NO_STORE_HEADERS }
      )
    }
    return NextResponse.json({ ok: true, user }, { headers: NO_STORE_HEADERS })
  } catch {
    return NextResponse.json(
      { ok: false, error: "库暂时不可读" },
      { status: 503, headers: NO_STORE_HEADERS }
    )
  }
}

/**
 * 个人自助绑定：只允许改自己的 ncPerson（NC 工号）与 email（联系邮箱）。
 * 角色 / 状态 / 用户名等仍由管理员在用户管理中维护，这里不接受。
 * 工号决定台账可见范围（合同按制单人、发票按业务员）：必须唯一，不能占用别人已绑的工号。
 */
export async function PATCH(request: NextRequest) {
  try {
    const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "未登录" },
        { status: 401, headers: NO_STORE_HEADERS }
      )
    }
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { ok: false, error: "请求格式错误" },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    const input = (body ?? {}) as Record<string, unknown>
    const data: { ncPerson?: string; email?: string } = {}

    if (typeof input.ncPerson === "string") {
      const value = input.ncPerson.trim()
      if (value && !/^[A-Za-z0-9_-]{1,32}$/.test(value)) {
        return NextResponse.json(
          { ok: false, error: "工号格式不正确（1–32 位字母、数字、下划线或短横线）" },
          { status: 400, headers: NO_STORE_HEADERS }
        )
      }
      if (value) {
        // 工号唯一：不能被其他账号占用（否则两人会看到同一份台账）。
        const taken = await prisma.user.findFirst({
          where: { ncPerson: value, NOT: { id: user.id } },
          select: { name: true, username: true },
        })
        if (taken) {
          const who = taken.name || taken.username || "其他账号"
          return NextResponse.json(
            { ok: false, error: `该工号已被「${who}」占用，请核对后再填` },
            { status: 409, headers: NO_STORE_HEADERS }
          )
        }
      }
      data.ncPerson = value
    }
    if (typeof input.email === "string") {
      const value = input.email.trim()
      if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        return NextResponse.json(
          { ok: false, error: "邮箱格式不正确" },
          { status: 400, headers: NO_STORE_HEADERS }
        )
      }
      data.email = value.slice(0, 120)
    }
    if (!Object.keys(data).length) {
      return NextResponse.json(
        { ok: false, error: "没有可更新的字段" },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data,
      select: { ncPerson: true, email: true },
    })
    return NextResponse.json({ ok: true, user: updated }, { headers: NO_STORE_HEADERS })
  } catch (error) {
    console.error("更新个人资料失败", error)
    return NextResponse.json(
      { ok: false, error: "更新失败，请稍后重试" },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
