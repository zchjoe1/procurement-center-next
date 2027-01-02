/**
 * 材料等级匹配的纯规范化函数（客户端/服务端共用，不引入 Excel 解析库）。
 *
 * - 保留「(药)」「(药B)」「(含药)」等语义括号（不同括号等级不同）；
 * - 仅剥离纯数字/单位/百分比等规格括号；
 * - 供方名归一去掉括号内的简称/产地。
 */
export function baseNorm(raw: string): string {
  return String(raw ?? "")
    .normalize("NFKC")
    .replace(/[\s\u3000]+/g, "")
    .replace(/[－—–]/g, "-")
    .toLowerCase()
}

export function normalizeMaterialKey(raw: string): string {
  return baseNorm(raw)
}

export function candidateMaterialKeys(raw: string): string[] {
  const base = normalizeMaterialKey(raw)
  const stripped = base.replace(
    /\((?:[\d.]+(?:\s*(?:kg|g|公斤|吨|t|ml|l|%))?|高纯|国产|进口)\)/gi,
    ""
  )
  return stripped && stripped !== base ? [base, stripped] : [base]
}

export function normalizeSupplierName(raw: string): string {
  return baseNorm(raw).replace(/\([^)]*\)/g, "").replace(/[()]/g, "")
}

export function normalizeInvoiceSupplier(raw: string): string {
  return normalizeSupplierName(raw)
}

export const GRADE_SET = new Set(["A", "B", "C"])
