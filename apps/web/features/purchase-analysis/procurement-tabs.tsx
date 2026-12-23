"use client"

import { Suspense } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

export type ProcurementView = "report" | "price" | "starmap"

const TABS = [
  {
    value: "report",
    label: "采购报表",
    short: "报表",
    href: "/analysis/procurement",
  },
  {
    value: "price",
    label: "价格趋势",
    short: "趋势",
    href: "/analysis/procurement?view=price",
  },
  {
    value: "starmap",
    label: "供应关系",
    short: "关系",
    href: "/analysis/procurement?view=starmap",
  },
] as const

function activeProcurementTab(search: URLSearchParams): ProcurementView {
  const view = search.get("view")
  if (view === "starmap") return "starmap"
  if (view === "price") return "price"
  return "report"
}

/** 保留当前选中的年份，切回采购报表时不丢筛选。 */
function hrefOf(tab: (typeof TABS)[number], year: string | null) {
  if (tab.value !== "report" || !year) return tab.href
  return `${tab.href}?year=${encodeURIComponent(year)}`
}

function ProcurementTabsInner() {
  const search = useSearchParams()
  const active = activeProcurementTab(search)
  const year = search.get("year")

  return (
    <Tabs value={active}>
      <TabsList className="max-w-full">
        {TABS.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="min-w-16 px-4 text-sm"
            nativeButton={false}
            render={<Link href={hrefOf(tab, year)} />}
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

/**
 * 采购分析的页签（采购报表 / 价格趋势 / 供应关系）。照报表中心 ReportsTabs、
 * 供应商管理 SupplierTabs 的样式：灰轨胶囊款（Tabs 的 default 变体，
 * bg-muted 轨道 + 选中白底），放在 sticky 顶栏正中间，切换靠 URL
 * 的 ?view=price|starmap，服务端按视图取数。
 * useSearchParams 需要 Suspense 边界（同 TopProgressBar）。
 */
export function ProcurementTabs() {
  return (
    <Suspense fallback={null}>
      <ProcurementTabsInner />
    </Suspense>
  )
}

/** 手机端（< md）：页签与图形 Logo 同排放在顶栏里，替代品牌文字。 */
export function ProcurementTabsInline() {
  return (
    <Suspense fallback={null}>
      <ProcurementTabsInlineInner />
    </Suspense>
  )
}

function ProcurementTabsInlineInner() {
  const search = useSearchParams()
  const active = activeProcurementTab(search)
  const year = search.get("year")

  return (
    <Tabs value={active}>
      <TabsList variant="line" className="h-8 w-fit max-w-full justify-start gap-4 p-0">
        {TABS.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="px-0 text-sm after:bottom-0"
            nativeButton={false}
            render={<Link href={hrefOf(tab, year)} />}
          >
            {tab.short}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
