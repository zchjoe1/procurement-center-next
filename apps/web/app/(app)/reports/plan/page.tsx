import type { Metadata } from "next"
import { cookies } from "next/headers"

import { PlanReport } from "@/features/reports-plan/plan-report"
import { getPlanActuals } from "@/features/reports-plan/plan-actuals-live"
import { buildRebuildPlanData } from "@/features/reports-plan/rebuild-plan-data"
import { SESSION_COOKIE, getSessionUser } from "@/lib/auth"

export const metadata: Metadata = {
  title: "计划 · 报表中心",
  description: "年度采购计划：计划金额与数量、分类汇总、明细与计划实际对比。",
}

// 与库存页/日报页一致：服务端取数后把数据随 HTML 一起返回，打开即出，不等待客户端接口
export const dynamic = "force-dynamic"

export default async function ReportsPlanPage() {
  // 空库且 NC 桥不可用时允许降级为空态（不抛 500），与库存页一致。
  const [rebuild, actuals, cookieStore] = await Promise.all([
    buildRebuildPlanData().catch((error) => {
      console.warn(
        "[reports/plan] 加载重建计划失败，降级为空态：",
        error instanceof Error ? error.message : String(error)
      )
      return null
    }),
    getPlanActuals(),
    cookies(),
  ])
  const user = await getSessionUser(cookieStore.get(SESSION_COOKIE)?.value).catch(
    () => null
  )
  const canUpload = user?.role === "admin"
  return (
    <div className="flex w-full min-w-0 flex-1 flex-col items-start gap-4">
      <PlanReport initialData={rebuild} actuals={actuals} canUpload={canUpload} />
    </div>
  )
}
