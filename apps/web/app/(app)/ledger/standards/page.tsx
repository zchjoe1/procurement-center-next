import type { Metadata } from "next"

import { getNavItem } from "@/components/app-shell/data"
import { StockLedger } from "@/components/blocks/solution-inventory-2/stock-ledger"
import { getStandards } from "@/lib/standards-data"

const PAGE = getNavItem("/ledger/standards")

export const metadata: Metadata = {
  title: PAGE.title,
  description: PAGE.description,
}

export default async function StandardsPage() {
  const rows = await getStandards()

  return (
    <>
      <h1 className="sr-only">{PAGE.title}</h1>
      <div className="flex w-full flex-1 flex-col items-start gap-4">
        {rows.length ? (
          <StockLedger rows={rows} />
        ) : (
          <div className="text-muted-foreground flex min-h-64 w-full items-center justify-center text-sm">
            标准库暂不可用（数据源连接失败）。
          </div>
        )}
      </div>
    </>
  )
}
