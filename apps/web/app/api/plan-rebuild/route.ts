import { NextResponse } from "next/server"

import { PlanBridgeUnavailableError } from "@/features/reports-plan/plan-bridge"
import {
  buildRebuildPlanData,
  createDegradedRebuildPlanData,
} from "@/features/reports-plan/rebuild-plan-data"
import { requireSession } from "@/lib/require-session"

export const dynamic = "force-dynamic"

/** 2027 重建计划数据：发票（价格）+ 桥出库（需求）+ rawmat（库存/储备），只读。 */
export async function GET(request: Request) {
  const denied = await requireSession(request)
  if (denied) return denied
  try {
    const force = new URL(request.url).searchParams.get("refresh") === "1"
    return NextResponse.json(await buildRebuildPlanData(force))
  } catch (error) {
    if (error instanceof PlanBridgeUnavailableError) {
      console.warn("[api/plan-rebuild] NC 桥不可用，返回降级空数据：", error.message)
      return NextResponse.json(
        createDegradedRebuildPlanData(
          error.reason === "unconfigured"
            ? error.message
            : `NC 桥暂不可达，已返回降级空数据（${error.message}）`
        ),
        { headers: { "Cache-Control": "no-store" } }
      )
    }
    console.error(
      "[api/plan-rebuild] 重建计划数据生成失败：",
      error instanceof Error ? error.message : String(error)
    )
    return NextResponse.json(
      { error: "重建计划数据生成失败，请稍后重试" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    )
  }
}
