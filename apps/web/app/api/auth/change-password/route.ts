import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, hashPassword, tokenFromCookie, verifyPassword } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { NO_STORE } from "@/lib/http-cache"
import { invalidateSessionsForUser } from "@/lib/proxy-session-cache"

const NO_STORE_HEADERS = { "Cache-Control": NO_STORE } as const

/**
 * 个人修改密码：登录用户凭「当前密码」换新密码。
 *
 * - 校验当前密码（scrypt 同 login）；新密码 ≥6 位（与注册/管理员重置同口径），
 *   且不能与当前密码相同。
 * - 修改后作废**其它**会话（其它设备需重新登录），当前会话保留 → 不用重新登录。
 * - 审计只记事件，不记密码明文（与 admin 重置同纪律）。
 */
export async function POST(request: NextRequest) {
  try {
    const token = tokenFromCookie(request.headers.get("cookie"))
    const actor = await getSessionUser(token)
    if (!actor || !token) {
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
        { ok: false, error: "请求体格式错误" },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    const { currentPassword, newPassword } = (body ?? {}) as {
      currentPassword?: unknown
      newPassword?: unknown
    }
    if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
      return NextResponse.json(
        { ok: false, error: "请填写当前密码与新密码" },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    if (newPassword.length < 6) {
      return NextResponse.json(
        { ok: false, error: "新密码至少 6 位" },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    if (newPassword === currentPassword) {
      return NextResponse.json(
        { ok: false, error: "新密码不能与当前密码相同" },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }

    const user = await prisma.user.findUnique({ where: { id: actor.id } })
    if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
      return NextResponse.json(
        { ok: false, error: "当前密码不正确" },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    if (user.status !== "approved") {
      return NextResponse.json(
        { ok: false, error: "账号当前不可用，请联系管理员" },
        { status: 403, headers: NO_STORE_HEADERS }
      )
    }

    const passwordHash = await hashPassword(newPassword)
    await prisma.$transaction([
      prisma.user.update({
        where: { id: actor.id },
        data: { passwordHash },
      }),
      prisma.session.deleteMany({ where: { userId: actor.id, token: { not: token } } }),
    ])
    invalidateSessionsForUser({
      userId: actor.id,
      username: actor.username,
      exceptToken: token,
    })
    // 审计旁路：留痕失败只告警，不应让已生效的改密返回失败（表缺失/库锁定）。
    try {
      await prisma.auditLog.create({
        data: {
          entity: "user",
          entityId: String(actor.id),
          action: "password_changed",
          actorId: actor.id,
          actorName: actor.name || actor.username,
          before: "{}",
          after: JSON.stringify({ ok: true }),
        },
      })
    } catch (auditError) {
      console.warn(
        `[change-password] 审计写入失败: ${auditError instanceof Error ? auditError.message : String(auditError)}`
      )
    }

    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
  } catch {
    return NextResponse.json(
      { ok: false, error: "库暂时不可读，请稍后重试" },
      { status: 503, headers: NO_STORE_HEADERS }
    )
  }
}
