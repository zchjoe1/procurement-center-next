import { NextRequest, NextResponse } from "next/server"

import { getQualityBatches } from "@/lib/quality-data"
import { QUALITY_SORT_FIELDS, type QualitySortBy } from "@/lib/quality/snapshot"
import { requireSession } from "@/lib/require-session"

/**
 * 质量分析明细的翻页/筛选口。
 * 与首屏共用 lib/quality-data.ts 的本地快照口径（prisma 直查，stale_at IS NULL）。
 */
export async function GET(request: NextRequest) {
  const denied = await requireSession(request)
  if (denied) return denied
  const params = request.nextUrl.searchParams
  const status = params.get("status")
  const verdict = params.get("verdict")
  try {
    const payload = await getQualityBatches({
      year: params.get("year") ?? undefined,
      page: Number(params.get("page")) || 1,
      pageSize: Number(params.get("pageSize")) || 20,
      status: status === "judged" || status === "testing" ? status : "all",
      search: params.get("search") ?? undefined,
      verdict:
        verdict === "合格" || verdict === "不合格" || verdict === "未判定"
          ? verdict
          : undefined,
      sortBy: QUALITY_SORT_FIELDS.includes(params.get("sortBy") as QualitySortBy)
        ? (params.get("sortBy") as QualitySortBy)
        : undefined,
      sortDir: params.get("sortDir") === "asc" ? "asc" : "desc",
    })
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    console.error("质量行取数失败", error)
    const message = "取数失败，请稍后重试"
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
