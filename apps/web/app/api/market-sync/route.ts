import { NextResponse } from "next/server"

import { syncMarketJob } from "@/lib/market-sync"
import { requireAdmin } from "@/lib/require-admin"

/** 手动触发一次行情同步：抓三个外部源并落 market_quote。调度器默认 6 小时一轮。 */
export async function POST(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  try {
    const result = await syncMarketJob()
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    console.error("行情同步失败", error)
    const message = "同步失败，请稍后重试"
    return NextResponse.json({ ok: false, message }, { status: 500 })
  }
}
