import { NextRequest, NextResponse } from "next/server"

import { qualitySnapshot } from "@/lib/quality-data"
import { requireSession } from "@/lib/require-session"

/**
 * 质量分析快照：本地 quality_tests 快照（stale_at IS NULL），按批归并后分页。
 * 参数与 Nest 版 /api/quality/snapshot 完全一致，前端无需改调用。
 */
export async function GET(request: NextRequest) {
  const denied = await requireSession(request)
  if (denied) return denied
  const params = request.nextUrl.searchParams
  try {
    const payload = await qualitySnapshot({
      year: params.get("year") ?? undefined,
      page: Number(params.get("page")) || undefined,
      pageSize: Number(params.get("pageSize")) || undefined,
      search: params.get("search") ?? undefined,
      verdict: params.get("verdict") ?? undefined,
      status: params.get("status") ?? undefined,
    })
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    console.error("质量快照取数失败", error)
    const message = "取数失败，请稍后重试"
    return NextResponse.json({ available: false, error: message }, { status: 500 })
  }
}
