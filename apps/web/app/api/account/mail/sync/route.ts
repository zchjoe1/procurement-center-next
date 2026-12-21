import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { syncAccounts } from "@/lib/mail-service"

/**
 * 立即同步我的邮箱（只读 IMAP，最多拉 last_uid 之后的新邮件）。
 * 日常由调度任务 mail-sync 每 30 分钟跑；此接口供界面手动触发 / 排查。
 * 写开关口径：属于个人自助绑定，与老系统一致不设额外开关；只同步自己名下的账号。
 */

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const NO_STORE = { "Cache-Control": "no-store" } as const

export async function POST(request: NextRequest) {
  const user = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!user) {
    return NextResponse.json({ ok: false, error: "未登录" }, { status: 401, headers: NO_STORE })
  }
  let accountId: number | undefined
  try {
    const body = (await request.json()) as { accountId?: unknown }
    if (body && body.accountId != null) accountId = Number(body.accountId)
  } catch {
    // 无 body 视为同步我的全部账号
  }
  try {
    const results = await syncAccounts({ userId: user.id, accountId })
    if (accountId != null && results.length === 0) {
      return NextResponse.json(
        { ok: false, error: "绑定不存在" },
        { status: 404, headers: NO_STORE }
      )
    }
    return NextResponse.json(
      {
        ok: true,
        results: results.map((r) => ({
          accountId: r.accountId,
          fetched: r.fetched,
          saved: r.saved,
          matched: r.matched,
          error: r.error,
        })),
      },
      { headers: NO_STORE }
    )
  } catch (error) {
    console.error("邮箱同步失败", error)
    return NextResponse.json(
      { ok: false, error: "同步失败，请稍后重试" },
      { status: 502, headers: NO_STORE }
    )
  }
}
