/**
 * 2027 计划结果快照（数据卷文件：data/plan-rebuild/2027.json）。
 *
 * 目的：内存缓存为空（重启 / 上传后清缓存）时不必等 NC 桥冷取 20 秒：
 * - buildRebuildPlanData 先读快照立即返回，后台再刷新；
 * - 每次成功刷新后原子写（tmp + rename）最新 RebuildPlanData，失败只 warn；
 * - 读取时校验基本形状，损坏/缺失按无快照处理。
 *
 * 测试用 PLAN_REBUILD_DATA_DIR 覆盖根目录（默认 process.cwd()，与其它数据文件一致）。
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"

import type { RebuildCategory, RebuildPlanData, RebuildRow } from "./rebuild-plan-data"

export function planSnapshotRootDir(): string {
  return process.env.PLAN_REBUILD_DATA_DIR || process.cwd()
}

export function planSnapshotPath(root = planSnapshotRootDir()) {
  return path.join(root, "data", "plan-rebuild", "2027.json")
}

type PlanSnapshotFile = {
  version: 1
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

export async function loadPlanSnapshot(
  root = planSnapshotRootDir()
): Promise<RebuildPlanData | null> {
  const file = planSnapshotPath(root)
  let text: string
  try {
    // ⛔ turbopackIgnore：运行期数据卷快照，不纳入 build 文件追踪。
    text = await readFile(/* turbopackIgnore: true */ file, "utf8")
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code
    if (code !== "ENOENT") {
      console.warn("[plan-rebuild] 读取计划快照失败，按无快照处理：", error)
    }
    return null
  }
  try {
    const parsed = JSON.parse(text) as unknown
    if (!isObject(parsed) || parsed.version !== 1 || !isValidPlanData(parsed.data)) {
      console.warn("[plan-rebuild] 计划快照格式不正确，按无快照处理")
      return null
    }
    return parsed.data
  } catch (error) {
    console.warn(
      "[plan-rebuild] 计划快照文件损坏，按无快照处理：" +
        (error instanceof Error ? error.message : String(error))
    )
    return null
  }
}

export async function savePlanSnapshot(
  data: RebuildPlanData,
  root = planSnapshotRootDir()
): Promise<void> {
  const file = planSnapshotPath(root)
  const dir = path.dirname(file)
  await mkdir(dir, { recursive: true })
  const payload: PlanSnapshotFile = {
    version: 1,
    savedAt: new Date().toISOString(),
    data,
  }
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tmp, JSON.stringify(payload), "utf8")
  await rename(tmp, file)
}
