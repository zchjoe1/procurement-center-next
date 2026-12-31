/**
 * 计划页「实际采购」的纯数据类型与静态回退（客户端组件可安全引入，不碰 Prisma）。
 *
 * 计划金额/数量由销售计划与算法定稿后不变；随实际采购自动更新的是
 * 「完成率」「计划 vs 实际」里的实际采购金额与截止开票日。
 * 服务端实时取数见 ./plan-actuals-live.ts。
 */
import {
  ACTUAL_BY_CATEGORY_YUAN,
  ACTUAL_THROUGH,
  ACTUAL_TOTAL_YUAN,
} from "./data/plan-actuals"

export type PlanActuals = {
  /** 年度实际采购总额（元） */
  totalByYear: Record<number, number>
  /** 年度各旧分类实际采购额（元），key 与 plan-data.ts 的 ACTUAL_KEYS 对齐 */
  byCategoryByYear: Record<number, Record<string, number>>
  /** 该年发票最后开票日 */
  throughByYear: Record<number, string>
}

/** 浏览器端/单测默认：静态实际数据（纯对象，可直接传客户端组件）。 */
export function staticPlanActuals(): PlanActuals {
  return {
    totalByYear: { ...ACTUAL_TOTAL_YUAN },
    byCategoryByYear: Object.fromEntries(
      Object.entries(ACTUAL_BY_CATEGORY_YUAN).map(([y, map]) => [Number(y), { ...map }])
    ),
    throughByYear: { ...ACTUAL_THROUGH },
  }
}
