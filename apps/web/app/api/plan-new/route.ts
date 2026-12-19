import { NextResponse } from "next/server"

import { buildNewPlan } from "@/features/reports-plan/new-plan"

export const dynamic = "force-dynamic"

/** 2027 新方案对比数据：桥（出库/库存）+ 本地库（2026 加权均价），只读。 */
export async function GET(request: Request) {
  try {
    const force = new URL(request.url).searchParams.get("refresh") === "1"
    return NextResponse.json(await buildNewPlan(force))
  } catch (error) {
    console.error("计划数据生成失败", error)
    return NextResponse.json(
      { error: "计划数据生成失败，请稍后重试" },
      { status: 502 }
    )
  }
}
