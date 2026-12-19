import { NextResponse } from "next/server"

import { invalidateQualitySnapshot } from "@/lib/quality-data"
import { syncQuality } from "@/lib/quality-sync"
import { requireAdmin } from "@/lib/require-admin"

/** 兼容旧路径 /api/quality-sync：真正实现在 lib/quality-sync.ts（只在 POST 触发）。 */
export async function POST(request: Request) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  try {
    const result = await syncQuality()
    if (result.ok) invalidateQualitySnapshot()
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    console.error("质量对账同步失败", error)
    const message = "同步失败，请稍后重试"
    return NextResponse.json({ ok: false, inserted: 0, message })
  }
}
