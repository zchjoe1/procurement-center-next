import { NextRequest, NextResponse } from "next/server"

import { qualityRecentBatches } from "@/lib/quality-data"
import { requireSession } from "@/lib/require-session"

/** 同一物料的近期批次（明细页上下文），按批归并、剔除送样 S 批。 */
export async function GET(request: NextRequest) {
  const denied = await requireSession(request)
  if (denied) return denied
  const params = request.nextUrl.searchParams
  try {
    const payload = await qualityRecentBatches(
      params.get("material") ?? "",
      Number(params.get("limit")) || 6
    )
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    // 上下文取不到只是少一块信息，不该让页面 500。
    console.error("质量上下文取数失败", error)
    const message = "取数失败，请稍后重试"
    return NextResponse.json({ ok: false, rows: [], error: message })
  }
}
