import type { Metadata } from "next"

import { getNavItem } from "@/components/app-shell/data"
import { ProjectBudget } from "@/features/budgets/components/project-budget"
import { getInventoryRows } from "@/lib/inventory-rows"

const PAGE = getNavItem("/inventory/product")

export const metadata: Metadata = {
  title: PAGE.title,
  description: PAGE.description,
}

// 产品库存页与材料库存页共用同一套版式（ReUI data-grid-advanced-27
// Project Budget），只靠 title/description 区分，理由见
// app/(app)/inventory/material/page.tsx 的注释。
//
// 上一版是「整页照搬材料库存」的 InvoiceManager（催收表），同样存在表头是
// 库存名词、内容是客户名与催收状态的问题。
export default async function CashFlowPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>
} = {}) {
  const { q } = (await searchParams) ?? {}
  // 服务端预取真数据，首屏就是真实库存，不闪假数据。取数失败时交给
  // ProjectBudget 的客户端 hook 重试并提示，不用假数据骗人。
  // 首屏 50 条；翻页由客户端按页取，HTML 不背全量行数。
  const initialData = await getInventoryRows("product", 1, 50).catch(
    () => undefined
  )
  return (
    <div className="flex w-full flex-1 items-start justify-center md:min-h-120 md:basis-0">
      <h1 className="sr-only">{PAGE.title}</h1>
      <ProjectBudget
        key={typeof q === "string" ? q : ""}
        title={PAGE.title}
        description="成品现存数量、安全库存与出库情况"
        inventory
        initialData={initialData}
        initialSearch={typeof q === "string" ? q : ""}
      />
    </div>
  )
}
