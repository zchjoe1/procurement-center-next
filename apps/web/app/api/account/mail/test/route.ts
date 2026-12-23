import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { ImapHostGuardError } from "@/lib/mail-host-guard"
import { providerOf } from "@/lib/mail-parse"
import { testAccount, testStoredAccount } from "@/lib/mail-service"

/**
 * 邮箱「测试连接」：真连一次 IMAP（只读 EXAMINE + LOGOUT），把可读结论给界面。
 * 两种入参：
 *   { accountId }  —— 用已绑定的密文凭据测（本人或管理员）
 *   { provider, host?, port?, username, secret } —— 绑定表单里未保存的凭据
 * 结论一律 200 { ok, message }；凭据不回显、不进日志。
 */

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const NO_STORE = { "Cache-Control": "no-store" } as const

export async function POST(request: NextRequest) {
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401, headers: NO_STORE })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json(
      { ok: false, error: "请求格式不正确" },
      { status: 400, headers: NO_STORE }
    )
  }

  try {
    if (body.accountId != null) {
      const stored = await testStoredAccount(user.id, Number(body.accountId), {
        isAdmin: user.role === "admin",
      })
      if (!stored) {
        return NextResponse.json(
          { ok: false, error: "绑定不存在" },
          { status: 404, headers: NO_STORE }
        )
      }
      return NextResponse.json(stored, { headers: NO_STORE })
    }

    if (
      body.port !== undefined &&
      body.port !== null &&
      typeof body.port !== "number" &&
      typeof body.port !== "string"
    ) {
      const message = "IMAP 端口无效（须为 1–65535 的整数）"
      return NextResponse.json(
        { ok: false, error: message, message },
        { status: 400, headers: NO_STORE }
      )
    }

    const provider = providerOf(typeof body.provider === "string" ? body.provider : "")
    const result = await testAccount({
      host: typeof body.host === "string" && body.host.trim() ? body.host : provider.host,
      port:
        typeof body.port === "number" || typeof body.port === "string"
          ? body.port
          : provider.port,
      username: typeof body.username === "string" ? body.username : "",
      secret: typeof body.secret === "string" ? body.secret : "",
    })
    return NextResponse.json(result, { headers: NO_STORE })
  } catch (error) {
    if (error instanceof ImapHostGuardError) {
      return NextResponse.json(
        { ok: false, error: error.message, message: error.message },
        { status: 400, headers: NO_STORE }
      )
    }
    console.error("邮箱测试连接失败", error)
    return NextResponse.json(
      { ok: false, error: "测试连接失败，请稍后重试" },
      { status: 502, headers: NO_STORE }
    )
  }
}
