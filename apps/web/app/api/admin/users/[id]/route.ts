import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, hashPassword, tokenFromCookie } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { markResetRequestsHandled } from "@/lib/password-reset"
import { invalidateSessionsForUser } from "@/lib/proxy-session-cache"

/**
 * 管理员用户变更（写操作，默认关）：
 * - PATCH：批准（pending→approved）、禁用/启用（approved↔disabled）、调角色（admin/viewer）、
 *   重置密码（password≥6位）。防呆：不能对操作者本人禁用/降级；disabled 与重置密码
 *   都清空该账号全部会话（即时踢下线，旧 token 立即失效）。
 * - DELETE：允许删除待审批（拒绝申请）及正式账号（approved/disabled）。
 *   防呆：不能删自己、不能删最后一个 admin。
 *
 * ⛔ 写开关 ALLOW_USER_WRITES 未设置即关（503），与供应商编辑同模式；只影响写。
 * ⛔ 审计不记密码明文：password_reset 只在 after 标记「已重置」。
 */
export const dynamic = "force-dynamic"

function writesEnabled(): boolean {
  return /^(1|true|yes|on)$/i.test(process.env.ALLOW_USER_WRITES ?? "")
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await getSessionUser(
      tokenFromCookie(request.headers.get("cookie"))
    )
    if (!actor || actor.role !== "admin") {
      return NextResponse.json(
        { ok: false, error: "需要管理员权限" },
        { status: 403 }
      )
    }
    if (!writesEnabled()) {
      return NextResponse.json(
        { ok: false, error: "用户管理功能尚未开启（需设置 ALLOW_USER_WRITES=1）" },
        { status: 503 }
      )
    }

    const id = Number((await params).id)
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        { ok: false, error: "用户 id 不合法" },
        { status: 400 }
      )
    }

    let body: { status?: string; role?: string; password?: string }
    try {
      body = (await request.json()) as { status?: string; role?: string; password?: string }
    } catch {
      return NextResponse.json(
        { ok: false, error: "请求格式错误" },
        { status: 400 }
      )
    }

    const status = body?.status
    const role = body?.role
    const password = body?.password
    if (status === undefined && role === undefined && password === undefined) {
      return NextResponse.json(
        { ok: false, error: "缺少要变更的字段（status / role / password）" },
        { status: 400 }
      )
    }
    // 重置密码：至少 6 位（与老系统 / 注册口径一致）。
    if (password !== undefined && (typeof password !== "string" || password.length < 6)) {
      return NextResponse.json(
        { ok: false, error: "新密码至少 6 位" },
        { status: 400 }
      )
    }
    if (
      status !== undefined &&
      !["approved", "disabled", "pending"].includes(status)
    ) {
      return NextResponse.json(
        { ok: false, error: "status 仅支持 approved / disabled / pending" },
        { status: 400 }
      )
    }
    if (role !== undefined && !["admin", "viewer"].includes(role)) {
      return NextResponse.json(
        { ok: false, error: "role 仅支持 admin / viewer" },
        { status: 400 }
      )
    }

    // 防呆：不能对本人禁用或降级（避免把唯一管理员锁在门外）。
    if (id === actor.id) {
      if (status && status !== "approved") {
        return NextResponse.json(
          { ok: false, error: "不能禁用当前登录的账号" },
          { status: 400 }
        )
      }
      if (role && role !== "admin") {
        return NextResponse.json(
          { ok: false, error: "不能调整自己的角色" },
          { status: 400 }
        )
      }
    }

    const user = await prisma.user.findUnique({ where: { id } })
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "用户不存在" },
        { status: 404 }
      )
    }

    // 状态迁移约束：pending 只能被批准或删除，禁用无意义；disabled 重启用回 approved。
    if (status === "disabled" && user.status !== "approved") {
      return NextResponse.json(
        {
          ok: false,
          error:
            user.status === "pending"
              ? "待审批账号请直接批准或拒绝，无需禁用"
              : "账号已禁用",
        },
        { status: 400 }
      )
    }
    if (
      status === "approved" &&
      user.status !== "disabled" &&
      user.status !== "pending"
    ) {
      return NextResponse.json(
        { ok: false, error: "账号已是批准状态" },
        { status: 400 }
      )
    }

    const data: { status?: string; role?: string; passwordHash?: string } = {}
    if (status !== undefined) data.status = status
    if (role !== undefined) data.role = role
    if (password !== undefined) data.passwordHash = await hashPassword(password)
    const resetsPassword = password !== undefined

    const shouldRevokeSessions =
      status === "disabled" || resetsPassword || role !== undefined
    let revokedTokens: string[] = []

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id },
        data,
        select: {
          id: true,
          username: true,
          name: true,
          role: true,
          status: true,
        },
      })
      // 禁用 / 重置密码即时踢下线：清空该账号全部会话，旧 token 立即失效。
      if (status === "disabled" || resetsPassword) {
        const rows = await tx.session.findMany({
          where: { userId: id },
          select: { token: true },
        })
        revokedTokens = rows.map((r) => r.token)
        await tx.session.deleteMany({ where: { userId: id } })
      }
      // ⛔ 审计不记密码明文：password_reset 只在 after 标记「已重置」。
      if (resetsPassword) {
        await tx.auditLog.create({
          data: {
            entity: "user",
            entityId: String(id),
            action: "password_reset",
            actorId: actor.id,
            actorName: actor.name || actor.username,
            before: "{}",
            after: JSON.stringify({ username: row.username, password: "已重置（明文不记录）" }),
          },
        })
      }
      return row
    })

    if (shouldRevokeSessions) {
      invalidateSessionsForUser({
        userId: id,
        username: updated.username,
        tokens: revokedTokens,
      })
    }

    if (resetsPassword) {
      // 忘记密码申请在该账号密码重置后自动销账（失败不影响改密结果）。
      await markResetRequestsHandled(id, actor.name || actor.username).catch(() => {})
    }

    return NextResponse.json({ ok: true, user: updated })
  } catch (error) {
    console.error("用户变更失败", error)
    return NextResponse.json(
      { ok: false, error: "变更失败，请稍后重试" },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await getSessionUser(
      tokenFromCookie(request.headers.get("cookie"))
    )
    if (!actor || actor.role !== "admin") {
      return NextResponse.json(
        { ok: false, error: "需要管理员权限" },
        { status: 403 }
      )
    }
    if (!writesEnabled()) {
      return NextResponse.json(
        { ok: false, error: "用户管理功能尚未开启（需设置 ALLOW_USER_WRITES=1）" },
        { status: 503 }
      )
    }

    const id = Number((await params).id)
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        { ok: false, error: "用户 id 不合法" },
        { status: 400 }
      )
    }
    if (id === actor.id) {
      return NextResponse.json(
        { ok: false, error: "不能删除当前登录的账号" },
        { status: 400 }
      )
    }

    const user = await prisma.user.findUnique({ where: { id } })
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "用户不存在" },
        { status: 404 }
      )
    }
    // 防呆：最后一个 admin 不能删（否则系统无人可管理）。仅当目标是 admin 且已批准时才拦。
    if (user.role === "admin" && user.status === "approved") {
      const adminCount = await prisma.user.count({
        where: { role: "admin", status: "approved" },
      })
      if (adminCount <= 1) {
        return NextResponse.json(
          { ok: false, error: "不能删除最后一个管理员账号" },
          { status: 400 }
        )
      }
    }

    let deletedTokens: string[] = []
    await prisma.$transaction(async (tx) => {
      const rows = await tx.session.findMany({
        where: { userId: id },
        select: { token: true },
      })
      deletedTokens = rows.map((r) => r.token)
      await tx.session.deleteMany({ where: { userId: id } })
      await tx.user.delete({ where: { id } })
      await tx.auditLog.create({
        data: {
          entity: "user",
          entityId: String(id),
          action: "delete",
          actorId: actor.id,
          actorName: actor.name || actor.username,
          before: JSON.stringify({
            username: user.username,
            name: user.name,
            role: user.role,
            status: user.status,
          }),
          after: "{}",
        },
      })
    })
    invalidateSessionsForUser({
      userId: id,
      username: user.username,
      tokens: deletedTokens,
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("用户删除失败", error)
    return NextResponse.json(
      { ok: false, error: "删除失败，请稍后重试" },
      { status: 500 }
    )
  }
}
