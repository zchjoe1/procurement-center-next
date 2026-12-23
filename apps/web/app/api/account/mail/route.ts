import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { ImapHostGuardError } from "@/lib/mail-host-guard"
import {
  getMailOverview,
  removeAccount,
  saveAccount,
  syncAccountById,
} from "@/lib/mail-service"

/**
 * 个人设置 → 偏好设置 → 邮箱（发票凭证）。
 *
 * GET   我的邮箱绑定（账号 / 状态 / 统计；绝不回显凭据）
 * POST  绑定 / 更新自己的邮箱 { provider, host?, port?, username, secret }
 *        成功后后台触发一次首次同步（不阻塞接口，失败落 last_error）
 * DELETE ?id= 解绑并清除该邮箱拉下来的邮件元数据
 */

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const NO_STORE = { "Cache-Control": "no-store" } as const

function jsonOk(data: object = {}) {
  return NextResponse.json({ ok: true, ...data }, { headers: NO_STORE })
}

function jsonFail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status, headers: NO_STORE })
}

async function currentUser(request: NextRequest) {
  return getSessionUser(tokenFromCookie(request.headers.get("cookie")))
}

export async function GET(request: NextRequest) {
  const user = await currentUser(request)
  if (!user) return jsonFail("未登录", 401)
  try {
    return jsonOk(await getMailOverview(user.id))
  } catch (error) {
    console.error("读取邮箱绑定失败", error)
    return jsonFail("读取邮箱绑定失败，请稍后重试", 502)
  }
}

export async function POST(request: NextRequest) {
  const user = await currentUser(request)
  if (!user) return jsonFail("未登录", 401)

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return jsonFail("请求格式不正确", 400)
  }

  if (
    body.port !== undefined &&
    body.port !== null &&
    typeof body.port !== "number" &&
    typeof body.port !== "string"
  ) {
    return jsonFail("IMAP 端口无效（须为 1–65535 的整数）", 400)
  }

  try {
    const id = await saveAccount({
      userId: user.id,
      provider: typeof body.provider === "string" ? body.provider : undefined,
      host: typeof body.host === "string" ? body.host : undefined,
      port:
        typeof body.port === "number" || typeof body.port === "string"
          ? body.port
          : undefined,
      username: typeof body.username === "string" ? body.username : undefined,
      secret: typeof body.secret === "string" ? body.secret : undefined,
    })
    // 后台首次同步：不等待结果，不把网络耗时压在保存请求上。
    void syncAccountById(id).catch(() => {})
    return jsonOk({ id })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (
      error instanceof ImapHostGuardError ||
      /缺少|暂不支持|OAuth2|禁止连接|IMAP 主机|IMAP 端口/.test(message)
    ) {
      return jsonFail(message, 400)
    }
    console.error("绑定邮箱失败", error)
    return jsonFail("绑定邮箱失败，请稍后重试", 502)
  }
}

export async function DELETE(request: NextRequest) {
  const user = await currentUser(request)
  if (!user) return jsonFail("未登录", 401)

  const id = Number(new URL(request.url).searchParams.get("id") || 0)
  if (!Number.isInteger(id) || id <= 0) return jsonFail("缺少绑定 id", 400)

  try {
    const result = await removeAccount(user.id, id, { isAdmin: user.role === "admin" })
    if (!result.ok) return jsonFail(result.message, result.status)
    return jsonOk({ removed: result.removed })
  } catch (error) {
    console.error("解绑邮箱失败", error)
    return jsonFail("解绑邮箱失败，请稍后重试", 502)
  }
}
