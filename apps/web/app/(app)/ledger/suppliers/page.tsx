import type { Metadata } from "next"
import { cookies } from "next/headers"
import { Suspense } from "react"

import { getNavItem } from "@/components/app-shell/data"
import { SupplierCoveragePanel } from "@/features/suppliers/supplier-coverage"
import { SupplierHealthStrip } from "@/features/suppliers/supplier-health-strip"
import { SupplierKpiCards } from "@/features/suppliers/supplier-kpi-cards"
import { SupplierGapsPanel } from "@/features/suppliers/supplier-gaps"
import { SupplierGradeImportButton } from "@/features/suppliers/supplier-grade-import"
import { SupplierAuditLog } from "@/features/transactions/components/supplier-audit-log"
import { getSupplierCoverage, getSupplierInitial } from "@/lib/supplier-data"
import { SESSION_COOKIE, getSessionUser } from "@/lib/auth"
import { slimSupplierEvents, suppliersToEvents } from "@/lib/supplier-events"

import { SuppliersSkeleton } from "../../_skeletons"

const PAGE = getNavItem("/ledger/suppliers")

export const metadata: Metadata = {
  title: PAGE.title,
  description: PAGE.description,
}

/**
 * 供应商管理：ReUI solution-dev-ops-2（Infra Audit Log）原生块。
 * 表格、抽屉、详情面板全部沿用 registry 原版，只换数据源：
 * 真库 supplier / supplier_doc / supplier_visit → AuditEvent。
 *
 * 顶部是四张 KPI 卡（2026-12-07 用户拍板的版式，替代原「供应商构成」卡）：
 * 总数 / 已分级 / 资质覆盖 / 资料待完善，数字全部直读库。
 *
 * 骨架放在页面内的 Suspense：段级 loading.tsx 会让子路由（考察报告详情）
 * 变成流式响应，notFound() 只能回 200（响应头已先发出）。
 */
async function SuppliersContent({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>
}) {
  const { q } = (await searchParams) ?? {}
  const [initial, coverage, cookieStore] = await Promise.all([
    getSupplierInitial(),
    getSupplierCoverage(),
    cookies(),
  ])
  const user = await getSessionUser(cookieStore.get(SESSION_COOKIE)?.value)
  const canEditSupplier = user?.role === "admin"
  // 首屏只传摘要事件（年度分材料金额 / 近 5 年合计 / 资质 / 考察明细打开抽屉时按需取），
  // 354 家供应商的 RSC 载荷从 ~389KB 降到 ~277KB，HTML 同步瘦身（性能审计 A2）。
  const events = slimSupplierEvents(suppliersToEvents(initial.rows))

  return (
    <div className="flex flex-col gap-3">
      <SupplierKpiCards stats={initial.stats} coverage={coverage} />
      <SupplierAuditLog
        key={typeof q === "string" ? q : ""}
        events={events}
        canEditSupplier={canEditSupplier}
        headerActions={
          canEditSupplier ? <SupplierGradeImportButton /> : undefined
        }
        initialSearch={typeof q === "string" ? q : ""}
        summaryStrip={
          <SupplierHealthStrip data={coverage} stats={initial.stats}>
            <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-5">
              <div className="min-w-0 @4xl:col-span-3">
                <SupplierCoveragePanel data={coverage} />
              </div>
              <div className="min-w-0 @4xl:col-span-2">
                <SupplierGapsPanel data={coverage} />
              </div>
            </div>
          </SupplierHealthStrip>
        }
      />
    </div>
  )
}

export default function SuppliersPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>
} = {}) {
  return (
    <>
      <h1 className="sr-only">{PAGE.title}</h1>
      <Suspense fallback={<SuppliersSkeleton />}>
        <SuppliersContent searchParams={searchParams} />
      </Suspense>
    </>
  )
}
