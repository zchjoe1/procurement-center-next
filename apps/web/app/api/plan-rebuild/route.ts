import { NextResponse } from "next/server"

import { buildRebuildPlanData } from "@/features/reports-plan/rebuild-plan-data"

export const dynamic = "force-dynamic"

/** 2027 重建计划数据：发票（价格）+ 桥出库（需求）+ rawmat（库存/储备），只读。 */
export async function GET(request: Request) {
  try {
    const force = new URL(request.url).searchParams.get("refresh") === "1"
    return NextResponse.json(await buildRebuildPlanData(force))
  } catch (error) {
    console.error("重建计划数据生成失败", error)
    return NextResponse.json(
      { error: "重建计划数据生成失败，请稍后重试" },
      { status: 502 }
    )
  }
}
