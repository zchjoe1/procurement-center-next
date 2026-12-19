import type { Metadata } from "next"

import { getNavItem } from "@/components/app-shell/data"
import { VisitListView } from "@/features/ledger/suppliers/visit-list"
import { getVisitList } from "@/lib/supplier-visits"

const PAGE = getNavItem("/ledger/suppliers")

export const metadata: Metadata = {
  title: `${PAGE.title} · 考察报告`,
  description: "供应商实地考察报告：考察日期、考察人员与现场照片；点查看进入详情页读全文。",
}

/**
 * 供应商考察报告列表。
 *
 * 结构照老系统：4 张统计卡 + 搜索 + 表格 5 列 + 10 行一屏（无分页）。
 * 数据直读 supplier_visit / supplier_visit_photo / supplier_doc；
 * 新版只读，没有上传与删除。
 */
export default async function SupplierVisitsPage() {
  const data = await getVisitList()

  return (
    <>
      <h1 className="sr-only">{PAGE.title} · 考察报告</h1>
      <VisitListView data={data} />
    </>
  )
}
