import { z } from "zod"

/**
 * 供应商档案编辑（试点）的共享契约。
 *
 * 服务端 `app/api/suppliers/[id]/route.ts` 与抽屉表单都 parse 这一份，
 * 字段规则只有一处，避免「前端能填、后端拒收」或反之。
 *
 * 口径（2026-12-07 主管拍板）：
 * - category 存库值：A / B / C / 空串（空串 = 未分级，不能写 null 或「未分级」）
 * - status 存库值：已定点 / 非定点；`designated` 由 status 推导，服务端同写
 * - 第一批开放 5 个字段 + 电话（2026-12-24 补）；名称/rating/lead_time 仍属第二批
 */

export const SUPPLIER_CATEGORIES = ["", "A", "B", "C"] as const
export const SUPPLIER_STATUSES = ["已定点", "非定点"] as const

export type SupplierCategory = (typeof SUPPLIER_CATEGORIES)[number]
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number]

export const supplierUpdateSchema = z.object({
  category: z.enum(SUPPLIER_CATEGORIES),
  status: z.enum(SUPPLIER_STATUSES),
  contact: z.string().trim().max(40, "联系人最多 40 字"),
  phone: z.string().trim().max(40, "电话最多 40 字"),
  address: z.string().trim().max(200, "地址最多 200 字"),
  materials: z.string().trim().max(200, "供货物资最多 200 字"),
  /** 乐观锁：客户端读到的版本号，不匹配时服务端返回 409。 */
  version: z.number().int().nonnegative(),
})

export type SupplierUpdateInput = z.infer<typeof supplierUpdateSchema>

/** 定点状态 → 老库第二个同义字段 designated（两列必须同写）。 */
export function designatedOf(status: SupplierStatus): "定点" | "非定点" {
  return status === "已定点" ? "定点" : "非定点"
}

/** 存库分级 → 档案里的显示原文（A级 / 未分级）。 */
export function gradeOfCategory(category: SupplierCategory): "A级" | "B级" | "C级" | "未分级" {
  return category === "A" ? "A级" : category === "B" ? "B级" : category === "C" ? "C级" : "未分级"
}

/** 档案里的分级原文（A级 / 未分级）→ 可编辑的存库值。 */
export function categoryOfGrade(grade: string): SupplierCategory {
  const value = String(grade ?? "").trim().toUpperCase().replace("级", "")
  return value === "A" || value === "B" || value === "C" ? value : ""
}
