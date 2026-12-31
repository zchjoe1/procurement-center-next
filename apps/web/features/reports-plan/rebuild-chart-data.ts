/**
 * 重建计划 → ReUI chart-27 的 CategoryPeriodsData。
 * 只接数据：一个 2027 期间、12 个品类（金额转万元）、上期用 2026 实际（经 actualAmountOf 按分类映射求和）。
 * 周期切换只有这一年，没有教程里的 7/30/90 天假选项；分组/下钻由组件在 data 模式下自带隐藏。
 */
import type { CategoryPeriodsData } from "@/components/blocks/chart-27/components/data"

import { actualAmountOf } from "./plan-data"
import { staticPlanActuals, type PlanActuals } from "./plan-actuals-types"
import type { RebuildPlanData } from "./rebuild-plan-data"

const wan = (yuan: number) => Math.round(yuan / 1e4)

export function toRebuildCategoryPeriods(
  data: RebuildPlanData,
  actuals: PlanActuals = staticPlanActuals()
): CategoryPeriodsData {
  const actual2026 = actuals.byCategoryByYear[2026] ?? {}
  const sources = [...data.categories]
    .sort((a, b) => b.amount - a.amount)
    .map((c, index) => ({
      // key 只做图案/SVG fragment id：用 ASCII，中文放 name 显示，避免 url(#中文) 解析失败
      key: `cat-${index}`,
      name: c.name,
      amount: wan(c.amount),
      previous: wan(actualAmountOf(c.name, actual2026)),
    }))
  const previousTotal = sources.reduce((sum, s) => sum + s.previous, 0)
  return {
    periods: [{
      value: "2027",
      label: "2027 年",
      caption: "2027 年采购计划",
      previous: "2026 年实际",
    }],
    inflows: {
      "2027": { total: wan(data.total), previousTotal, sources },
    },
  }
}
