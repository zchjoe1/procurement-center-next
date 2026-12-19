import { z } from "zod"

/**
 * 缺货清单 —— `/inventory/stockout` 的请求与响应契约。
 *
 * 前后端共用这一份：api 用它校验 query、约束返回值；web 用它派生类型与筛选
 * 档位文案。改口径只改这里，两边同时红或同时绿。
 *
 * 数量单位一律 **kg**（= 吨 × 1000），理由见 `../units.ts`。
 */

/** 缺货状态：out = 现存为 0；low = 有货但低于安全库存。 */
export const stockoutStatusSchema = z.enum(["out", "low"])
export type StockoutStatus = z.infer<typeof stockoutStatusSchema>

/**
 * 查询参数。
 *
 * 用 `z.coerce` 是因为 query string 里的值全是字符串——不转换的话
 * `page=2` 会变成 `"2"`，`min(1)` 的判断就失去意义。
 */
export const stockoutQuerySchema = z.object({
  keyword: z.string().trim().max(64).optional(),
  category: z.string().trim().max(32).optional(),
  status: z.enum(["all", "out", "low"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
})
export type StockoutQuery = z.infer<typeof stockoutQuerySchema>
export type StockoutStatusFilter = StockoutQuery["status"]

/**
 * 筛选档位的唯一来源。前端不要另抄一份中文标签——抄一份就多一处能悄悄
 * 和 api 的枚举脱钩的地方。顺序即界面上的展示顺序。
 */
export const STOCKOUT_STATUS_OPTIONS: readonly {
  value: StockoutStatusFilter
  label: string
}[] = [
  { value: "all", label: "全部" },
  { value: "out", label: "缺货" },
  { value: "low", label: "不足" },
]

/** 一条缺货记录。 */
export const stockoutRowSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  spec: z.string(),
  category: z.string(),
  qtyKg: z.number().int(),
  safetyStockKg: z.number().int(),
  gapKg: z.number().int(),
  snapshotDate: z.string().nullable(),
  status: stockoutStatusSchema,
})
export type StockoutRow = z.infer<typeof stockoutRowSchema>

/**
 * 分页结果。
 *
 * `outCount` / `lowCount` / `gapTotalKg` 是**全量**统计，不随分页变化——
 * 页脚的「共 N 项、缺货 X」不该因为翻到第 2 页就变。
 */
export const stockoutResponseSchema = z.object({
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
  outCount: z.number().int(),
  lowCount: z.number().int(),
  gapTotalKg: z.number().int(),
  rows: z.array(stockoutRowSchema),
})
export type StockoutResponse = z.infer<typeof stockoutResponseSchema>
