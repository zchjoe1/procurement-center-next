/**
 * 供应商供应材料口径：近 5 年发票聚合出的材料优先，没有发票再退回档案登记的「供货物资」。
 * 与「近 5 年供货额」同口径（purchase_invoice 近五年、别名归集），避免年初无发票时回退。
 * 抽屉 KPI 卡「供应材料 N 种」、档案页签、供应商列表表格共用这一处，避免卡片有数表格为空。
 */
export function supplierMaterialList(
  declared: string | null | undefined,
  invoiceMaterials: string[] | undefined
): { items: string[]; fromInvoice: boolean } {
  const fromInvoice = (invoiceMaterials ?? []).filter(Boolean)
  if (fromInvoice.length > 0) return { items: fromInvoice, fromInvoice: true }
  const text = (declared ?? "").trim()
  const items =
    text && text !== "—"
      ? text
          .split(/[、，,;；]/)
          .map((name) => name.trim())
          .filter(Boolean)
      : []
  return { items, fromInvoice: false }
}
