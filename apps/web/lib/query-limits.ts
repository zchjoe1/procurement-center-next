/**
 * 列表读路径的行数上限登记（2026-12-21 性能审计 P2-6）。
 *
 * - 列表接口一律带 take 上限（用户可见的清单类数据：用户/标准/别名/资质证件/任务状态）；
 * - 全表聚合读（首页趋势、库存行、缺货队列、搜索）不能加 take（会静默算错数），
 *   它们靠主数据规模约束，超过下方警戒线时必须改成聚合查询或游标分页。
 * ⛔ 不要把 take 加到聚合查询上；也不要因为「现在数据少」把这里调大而不评估内存。
 */
export const LIST_LIMITS = {
  adminUsers: 2000,
  standards: 2000,
  supplierAliases: 200,
  certDocs: 20000,
  jobStates: 200,
} as const

/** 全表聚合读的规模警戒线：超过就该改聚合/分页，不能继续全量拉进内存。 */
export const TABLE_SIZE_WARNINGS = {
  inventoryItem: 50_000,
  supplierDoc: 50_000,
  purchaseInvoice: 200_000,
  qualityTest: 500_000,
  ledgerContract: 50_000,
} as const
