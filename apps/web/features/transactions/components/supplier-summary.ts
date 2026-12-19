/**
 * 供应商事件摘要的唯一拼装处。
 *
 * 服务端 `supplierToEvent()` 与客户端「保存后回写」（audit-log）共用这一份，
 * 避免编辑保存后抽屉摘要仍显示旧联系人/地址。
 */

export type SupplierSummaryFields = {
  grade: string
  certCount: number
  visitCount: number
  expiringSoon: number
  contact: string
  phone: string
  address: string
  materials: string
}

export function supplierSummaryOf(supplier: SupplierSummaryFields): string {
  return [
    `${supplier.grade}供应商`,
    `资质 ${supplier.certCount} 张`,
    `考察报告 ${supplier.visitCount} 份`,
    `30 天内到期 ${supplier.expiringSoon} 张`,
    `联系人 ${supplier.contact}`,
    supplier.phone !== "—" ? `电话 ${supplier.phone}` : null,
    supplier.address !== "—" ? `地址 ${supplier.address}` : null,
    `供货物资 ${supplier.materials}`,
  ]
    .filter(Boolean)
    .join(" · ")
}
