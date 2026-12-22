import type { Metadata } from "next"
import { Suspense } from "react"

import { getNavItem } from "@/components/app-shell/data"
import { StockLedger } from "@/components/blocks/solution-inventory-2/stock-ledger"
import { getStandards } from "@/lib/standards-data"

import { TableSkeleton } from "../../_skeletons"

const PAGE = getNavItem("/ledger/standards")

export const metadata: Metadata = {
  title: PAGE.title,
  description: PAGE.description,
}

// 骨架放在页面内的 Suspense：段级 loading.tsx 会把整段变成流式响应，
// 详情页的 notFound() 就再也改不回 404 状态码（状态头已先发 200）。
async function StandardsContent() {
  const rows = await getStandards()

  return rows.length ? (
    <StockLedger rows={rows} />
  ) : (
    <div className="text-muted-foreground flex min-h-64 w-full items-center justify-center text-sm">
      标准库暂不可用（数据源连接失败）。
    </div>
  )
}

export default function StandardsPage() {
  return (
    <>
      <h1 className="sr-only">{PAGE.title}</h1>
      <div className="flex w-full flex-1 flex-col items-start gap-4">
        <Suspense
          fallback={
            <div className="flex w-full flex-col gap-3">
              <TableSkeleton rows={12} />
            </div>
          }
        >
          <StandardsContent />
        </Suspense>
      </div>
    </>
  )
}
