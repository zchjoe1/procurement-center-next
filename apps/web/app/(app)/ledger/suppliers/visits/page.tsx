import type { Metadata } from "next"
import { Suspense } from "react"

import { getNavItem } from "@/components/app-shell/data"
import { VisitListView } from "@/features/ledger/suppliers/visit-list"
import { getVisitList } from "@/lib/supplier-visits"

import { StatsSkeleton, TableSkeleton } from "../../../_skeletons"

const PAGE = getNavItem("/ledger/suppliers")

export const metadata: Metadata = {
  title: `${PAGE.title} · 考察报告`,
  description: "供应商实地考察报告：考察日期、考察人员与现场照片；点查看进入详情页读全文。",
}

// 骨架放在页面内的 Suspense：段级 loading.tsx 会让详情页的 notFound()
// 只能回 200（响应头已先发出），列表页自己流式不受影响。
async function VisitsContent() {
  const data = await getVisitList()
  return <VisitListView data={data} />
}

/**
 * 供应商考察报告列表。
 *
 * 结构照老系统：4 张统计卡 + 搜索 + 表格 5 列 + 10 行一屏（无分页）。
 * 数据直读 supplier_visit / supplier_visit_photo / supplier_doc；
 * 新版只读，没有上传与删除。
 */
export default function SupplierVisitsPage() {
  return (
    <>
      <h1 className="sr-only">{PAGE.title} · 考察报告</h1>
      <Suspense
        fallback={
          <div className="flex w-full flex-col gap-3">
            <StatsSkeleton count={4} />
            <TableSkeleton rows={10} />
          </div>
        }
      >
        <VisitsContent />
      </Suspense>
    </>
  )
}
