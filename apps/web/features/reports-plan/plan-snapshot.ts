/**
 * 2027 计划结果快照（SQLite：plan_rebuild_snapshots）。
 *
 * 目的：与质量页一致，把计算结果持久化在本地数据库，由后台定时任务刷新：
 * - 内存缓存为空（重启 / 上传后清缓存）时先读库立即返回，后台再刷新；
 * - 每次成功刷新后 upsert 最新 RebuildPlanData，失败保留旧快照；
 * - 读取时校验基本形状，损坏/缺失按无快照处理，首次访问自动重建写库。
 *
 * ⛔ 与 annual_plans / annual_plan_details（历史正式版）隔离，不动老方案数据。
 */
import { prisma } from "@/lib/db"

import type { RebuildCategory, RebuildPlanData, RebuildRow } from "./rebuild-plan-data"

export const PLAN_SNAPSHOT_YEAR = 2027
/**
 * 算法口径版本：改 rebuild-plan-data.ts 的价格/需求/库存/分类口径时必须递增，
 * 否则旧快照会被继续复用、计划金额与数量不会随新算法更新。
 */
export const PLAN_ALGO_VERSION = "2026-12-31-plan-lock"

type PlanSnapshotFile = {
  version: 1
  algoVersion: string
  savedAt: string
  data: RebuildPlanData
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function isValidRow(value: unknown): value is RebuildRow {
  if (!isObject(value)) return false
  return (
    typeof value.name === "string" &&
    typeof value.category === "string" &&
    isFiniteNumber(value.no) &&
    isFiniteNumber(value.price) &&
    isFiniteNumber(value.need) &&
    isFiniteNumber(value.reserve) &&
    isFiniteNumber(value.total) &&
    isFiniteNumber(value.stock) &&
    isFiniteNumber(value.qty) &&
    isFiniteNumber(value.amount)
  )
}

function isValidCategory(value: unknown): value is RebuildCategory {
  if (!isObject(value)) return false
  return (
    typeof value.name === "string" &&
    isFiniteNumber(value.qty) &&
    isFiniteNumber(value.amount) &&
    isFiniteNumber(value.rows) &&
    isFiniteNumber(value.monthlyQty) &&
    isFiniteNumber(value.monthlyAmount) &&
    isFiniteNumber(value.quarterlyQty) &&
    isFiniteNumber(value.quarterlyAmount)
  )
}

function isValidSalesPlanSummary(value: unknown): boolean {
  // 旧快照没有该字段：允许缺省（导出会回退默认销售计划），有值时必须完整合法
  if (value === undefined) return true
  if (!isObject(value)) return false
  return (
    isFiniteNumber(value.electrode) &&
    isFiniteNumber(value.wire) &&
    isFiniteNumber(value.strip) &&
    isFiniteNumber(value.flux) &&
    isFiniteNumber(value.nonferrous) &&
    isFiniteNumber(value.total)
  )
}

export function isValidPlanData(value: unknown): value is RebuildPlanData {
  if (!isObject(value)) return false
  if (typeof value.year !== "number" || typeof value.generatedAt !== "string") return false
  if (!Array.isArray(value.rows) || !value.rows.every(isValidRow)) return false
  if (!Array.isArray(value.categories) || !value.categories.every(isValidCategory)) return false
  if (!isFiniteNumber(value.total) || !isFiniteNumber(value.detailTotal)) return false
  if (!isFiniteNumber(value.bTotal)) return false
  if (!isValidSalesPlanSummary(value.salesPlanSummary)) return false
  return true
}

export async function loadPlanSnapshot(): Promise<RebuildPlanData | null> {
  let dataJson: string | null
  try {
    const row = await prisma.planRebuildSnapshot.findUnique({
      where: { year: PLAN_SNAPSHOT_YEAR },
      select: { dataJson: true },
    })
    dataJson = row?.dataJson ?? null
  } catch (error) {
    console.warn("[plan-rebuild] 读取计划快照失败，按无快照处理：", error)
    return null
  }
  if (!dataJson) return null
  try {
    const parsed = JSON.parse(dataJson) as unknown
    if (!isObject(parsed) || parsed.version !== 1 || !isValidPlanData(parsed.data)) {
      console.warn("[plan-rebuild] 计划快照格式不正确，按无快照处理")
      return null
    }
    if (parsed.algoVersion !== PLAN_ALGO_VERSION) {
      console.warn("[plan-rebuild] 计划算法版本已变更，按无快照处理并重新计算")
      return null
    }
    return parsed.data
  } catch (error) {
    console.warn(
      "[plan-rebuild] 计划快照数据损坏，按无快照处理：" +
        (error instanceof Error ? error.message : String(error))
    )
    return null
  }
}

export async function savePlanSnapshot(data: RebuildPlanData): Promise<void> {
  const payload: PlanSnapshotFile = {
    version: 1,
    algoVersion: PLAN_ALGO_VERSION,
    savedAt: new Date().toISOString(),
    data,
  }
  const dataJson = JSON.stringify(payload)
  const savedAt = new Date()
  await prisma.planRebuildSnapshot.upsert({
    where: { year: PLAN_SNAPSHOT_YEAR },
    create: {
      year: PLAN_SNAPSHOT_YEAR,
      dataJson,
      generatedAt: data.generatedAt,
      savedAt,
    },
    update: {
      dataJson,
      generatedAt: data.generatedAt,
      savedAt,
    },
  })
}
