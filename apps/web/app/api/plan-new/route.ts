import { NextResponse } from "next/server"

import { buildNewPlan } from "@/features/reports-plan/new-plan"
import { requireSession } from "@/lib/require-session"

export const dynamic = "force-dynamic"

/** 2027 新方案对比数据：桥（出库/库存）+ 本地库（2026 加权均价），只读。 */
export async function GET(request: Request) {
  const denied = await requireSession(request)
  if (denied) return denied
  try {
    const force = new URL(request.url).searchParams.get("refresh") === "1"
    const data = await buildNewPlan(force)
    return NextResponse.json(
      data,
      data.bridgeOffline ? { headers: { "Cache-Control": "no-store" } } : undefined
    )
  } catch (error) {
    console.error(
      "[api/plan-new] 计划数据生成失败：",
      error instanceof Error ? error.message : String(error)
    )
    return NextResponse.json(
      { error: "计划数据生成失败，请稍后重试" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    )
  }
}
