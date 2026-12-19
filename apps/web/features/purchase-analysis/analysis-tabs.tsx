"use client"

import Link from "next/link"

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

export type ProcurementView = "report" | "starmap"

/**
 * 采购分析的页签：采购报表（原有内容） / 供应星图（flow-4 画布）。
 * ReUI Tabs 的 line 变体原样（与设计稿一致），触发项渲染成 Next Link，
 * 切换靠 URL 的 ?view=starmap，服务端按视图取数。
 */
export function AnalysisTabs({
  active,
  year,
}: {
  active: ProcurementView
  year?: string
}) {
  const reportHref = year
    ? `/analysis/procurement?year=${encodeURIComponent(year)}`
    : "/analysis/procurement"

  return (
    <Tabs value={active}>
      <TabsList variant="line" className="h-8 gap-5">
        <TabsTrigger
          value="report"
          className="px-0 text-sm"
          nativeButton={false}
          render={<Link href={reportHref} />}
        >
          采购报表
        </TabsTrigger>
        <TabsTrigger
          value="starmap"
          className="px-0 text-sm"
          nativeButton={false}
          render={<Link href="/analysis/procurement?view=starmap" />}
        >
          供应星图
        </TabsTrigger>
      </TabsList>
    </Tabs>
  )
}
