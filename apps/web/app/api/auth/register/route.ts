import { Prisma } from "@prisma/client"
import { NextRequest, NextResponse } from "next/server"

import { prisma } from "@/lib/db"
import { hashPassword } from "@/lib/auth"
import { ensureUserColumns } from "@/lib/user-columns"

/** 注册 = 提交申请：建号后 status=pending，不发会话，等管理员批准。 */
export const dynamic = "force-dynamic"

type Registration =
  | { ok: true; username: string; name: string; password: string }
  | { ok: false; message: string }

export function validateRegistration(body: unknown): Registration {
  const input = (body ?? {}) as Record<string, unknown>
  const username = typeof input.username === "string" ? input.username.trim() : ""
  const name = typeof input.name === "string" ? input.name.trim() : ""
  const password = typeof input.password === "string" ? input.password : ""

  if (username.length < 3) {
    return { ok: false, message: "用户名至少 3 个字符" }
  }
  if (!name) {
    return { ok: false, message: "请输入姓名" }
  }
  if (password.length < 8) {
    return { ok: false, message: "密码至少 8 位" }
  }
  return { ok: true, username, name, password }
}

export async function POST(request: NextRequest) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { ok: false, message: "请求格式错误" },
      { status: 400 }
    )
  }

  const parsed = validateRegistration(body)
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, message: parsed.message }, { status: 400 })
  }

  try {
    await ensureUserColumns()
    const existing = await prisma.user.findUnique({
      where: { username: parsed.username },
      select: { id: true },
    })
    if (existing) {
      return NextResponse.json(
        { ok: false, message: "用户名已存在" },
        { status: 409 }
      )
    }

    await prisma.user.create({
      data: {
        username: parsed.username,
        name: parsed.name,
        passwordHash: hashPassword(parsed.password),
        role: "viewer",
        status: "pending",
      },
    })
    return NextResponse.json({
      ok: true,
      message: "注册成功，请等待管理员批准",
    })
  } catch (error) {
    // 并发提交撞唯一索引时同样按重名处理。
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { ok: false, message: "用户名已存在" },
        { status: 409 }
      )
    }
    console.error("注册异常", error)
    return NextResponse.json(
      { ok: false, message: "注册失败，请稍后重试" },
      { status: 500 }
    )
  }
}
