import type { Metadata } from "next"

import { getNavItem } from "@/components/app-shell/data"
import { SupplierGeoView } from "@/features/ledger/suppliers/supplier-geo-view"
import chinaPaths from "@/lib/china-provinces.json"
import { getSupplierGeo } from "@/lib/supplier-geo"

const PAGE = getNavItem("/ledger/suppliers")

export const metadata: Metadata = {
  title: `${PAGE.title} · 地理分布`,
  description: "供应商按省级行政区的分布：只统计可定位的地址，缺地址如实标注。",
}

/**
 * 供应商地理分布（设计稿方向 B）。
 *
 * 实现约定：
 * - 纯 SVG `<path>`，省界在构建期从公开 GeoJSON 转好（`lib/china-provinces.json`），
 *   运行时不请求外网、不引入 d3 / echarts / maplibre。
 * - 数据 `getSupplierGeo()` 直读 Prisma 的 supplier 表；比例分母是「已定位」家数。
 * - 0 家省份用最浅档，是真实的 0，不是缺失。
 */
export default async function SupplierMapPage() {
  const data = await getSupplierGeo()

  return (
    <>
      <h1 className="sr-only">{PAGE.title} · 地理分布</h1>
      <SupplierGeoView data={data} geo={chinaPaths} />
    </>
  )
}
