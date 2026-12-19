// 材料库存静态原型的数据契约，字段对齐现有后端 GET /api/raw-materials 的 rows。
export type MaterialStatus = "out" | "low" | "warn" | "watch" | "ok" | "na"

export interface Material {
  id: number
  material_code: string
  material_name: string
  category: string
  qty: number
  safety_stock: number
  qty_normal: number
  eoq: number
  gap: number
  status: MaterialStatus
}

/** 筛选档位：alert=需关注(out+low)、ok=充足(ok+warn+watch)、na 只在全部出现。 */
export type StatusFilter = "all" | "alert" | "out" | "low" | "ok"

export type SortKey = "default" | "code" | "name" | "qty" | "gap"
export type SortDir = "asc" | "desc"
