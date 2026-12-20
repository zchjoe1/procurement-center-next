import { NextRequest, NextResponse } from "next/server"

import { resetWatchlist } from "@/lib/price-trend"
import { requireAdmin } from "@/lib/require-admin"

/**
 * 价格趋势 · 恢复默认盯盘清单（管理员专属）。
 *
 * POST /api/price-trend/watchlist/reset → 删除 app_setting 里的自定义清单，
 * 页面回到「近期采购额 Top 8」默认清单。未登录由 requireAdmin 拦。
 */
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const NO_STORE = { "Cache-Control": "no-store" } as const

export async function POST(request: NextRequest) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  try {
    const result = await resetWatchlist()
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: result.status, headers: NO_STORE }
      )
    }
    return NextResponse.json({ ok: true }, { headers: NO_STORE })
  } catch {
    return NextResponse.json(
      { ok: false, error: "恢复失败，请稍后重试" },
      { status: 500, headers: NO_STORE }
    )
  }
}
