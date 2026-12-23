import { NextRequest, NextResponse } from "next/server"

import { QualityDetailError, qualityBatchDetail } from "@/lib/quality-data"
import { requireSession } from "@/lib/require-session"

/**
 * 单条委托的检测明细。
 *
 * 库里有 quality_test_items 快照就直接出；没有才问桥。桥不通且库内无快照
 * 时返回 502 + 原因，页面据此显示「读不到」，不编空表。
 */
export async function GET(request: NextRequest) {
  const denied = await requireSession(request)
  if (denied) return denied
  const entrust = request.nextUrl.searchParams.get("entrust") ?? ""
  try {
    const detail = await qualityBatchDetail(entrust)
    return NextResponse.json(detail, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    const domainError = error instanceof QualityDetailError ? error : null
    const status = domainError?.status ?? 500
    if (!domainError) console.error("质量明细取数失败", error)
    const message = domainError?.message ?? "明细取数失败，请稍后重试"
    return NextResponse.json(
      { error: message },
      { status, headers: { "Cache-Control": "no-store" } }
    )
  }
}
