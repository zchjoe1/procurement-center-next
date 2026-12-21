import type { Metadata } from "next"

import { getNavItem } from "@/components/app-shell/data"
import { LedgerView } from "@/features/ledger/ledger-view"
import { getLedgerInitial } from "@/lib/ledger-data"

const PAGE = getNavItem("/ledger/records")

export const metadata: Metadata = {
  title: PAGE.title,
  description: PAGE.description,
}

export default async function RecordsPage({
  searchParams,
}: {
  searchParams?: Promise<{ type?: string; q?: string }>
} = {}) {
  const { type, q } = (await searchParams) ?? {}
  const initial = await getLedgerInitial()

  return (
    <>
      <h1 className="sr-only">{PAGE.title}</h1>
      <div className="flex w-full flex-1 flex-col items-start">
        {initial.summary.months.length ? (
          <LedgerView
            key={`${type ?? ""}|${q ?? ""}`}
            initial={initial}
            initialTab={type === "invoice" ? "invoice" : "contract"}
            initialQuery={typeof q === "string" ? q : ""}
          />
        ) : (
          <div className="text-muted-foreground flex min-h-64 w-full items-center justify-center text-sm">
            数据暂不可用（数据源连接失败）。
          </div>
        )}
      </div>
    </>
  )
}
