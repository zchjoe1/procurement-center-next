/**
 * 供应商定点唯一口径：supplier.status === "已定点"。
 *
 * 老库另有 designated 字段（"定点"/"非定点"），schema 注释写明是同义的第二份，
 * 历史数据两处各写一份。地图页、资质页、档案页、考察页一律由 status 派生，
 * 避免同一家供应商在不同页面得出相反结论。
 */
export function designatedLabelOf(status: string): "定点" | "非定点" {
  return status === "已定点" ? "定点" : "非定点"
}
