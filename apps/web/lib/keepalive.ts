import { getHomeKpi } from "./home-kpi"
import { getHomeKpiTrend } from "./home-kpi-trend"
import { getHomeProcurementTrend } from "./home-procurement-trend"
import { getHomeStockTrend } from "./home-stock-trend"
import { getPurchaseAnalysis } from "./purchase-analysis"
import { getQualityOverview } from "./quality-data"
import { getStarMapData } from "./star-map"

/**
 * 缓存预热（老栈 swr-keepalive 的新栈版）。
 *
 * 新栈关键读缓存都是「TTL 5 分钟 + 过期后首个请求同步重建」：
 * 质量概览（quality/snapshot）、采购分析（purchase-analysis）、供应星图（star-map）
 * 以及首页四项聚合（home-kpi / home-procurement-trend / home-stock-trend / home-kpi-trend）。
 * 调度器每 4 分 30 秒在后台串行预热一次（TTL 内命中、到期前预热），用户打开对应页面时命中热缓存、不撞冷构建。
 * ⛔ 只读本地 SQLite，不打 NC / LIMS 桥；单轮失败不抛错，交由调度器落 job_state（铃铛会提示）。
 */
export type WarmResult = { ok: boolean; message: string }

export async function warmDecisionCaches(): Promise<WarmResult> {
  const started = Date.now()
  const failed: string[] = []
  const tasks: [string, () => Promise<unknown>][] = [
    ["质量概览", () => getQualityOverview()],
    ["采购分析", () => getPurchaseAnalysis()],
    ["供应星图", () => getStarMapData()],
    ["首页 KPI", () => getHomeKpi()],
    ["首页采购趋势", () => getHomeProcurementTrend()],
    ["首页库存趋势", () => getHomeStockTrend()],
    ["首页指标趋势", () => getHomeKpiTrend()],
  ]
  for (const [label, fn] of tasks) {
    try {
      await fn()
    } catch {
      failed.push(label)
    }
  }
  const elapsed = Date.now() - started
  if (failed.length > 0) {
    return {
      ok: false,
      message: `缓存预热部分失败：${failed.join("、")}（${elapsed}ms）`,
    }
  }
  return { ok: true, message: `已预热 ${tasks.length} 项缓存（${elapsed}ms）` }
}
