/**
 * 2027 销售计划的服务端存储（原件落数据卷，解析结果落 SQLite sales_plan_snapshots）。
 *
 * - 原件：data/uploads/plan-sales/<安全文件名>.xlsx（原名只进元数据）
 * - 解析结果：SQLite sales_plan_snapshots（替代旧 data/sales-plans/2027.json）
 * - 兼容旧文件：库中无记录时仍可读旧 JSON，并幂等回写库完成平滑迁移；
 *   读取失败/文件缺失/JSON 损坏时返回 null，并 console.warn；调用方回退内置默认值。
 */
import { createHash } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"

import { prisma } from "@/lib/db"

import {
  parseSalesPlanXlsx,
  previewToCategories,
  validateSavedSalesPlan,
  type SalesPlanData,
  type SalesPlanPreview,
} from "./sales-plan-2027"

const PLAN_YEAR = 2027 as const

export function salesPlanRootDir(): string {
  return process.env.PLAN_SALES_DATA_DIR || process.cwd()
}

export function salesPlanPaths(root = salesPlanRootDir()) {
  return {
    uploadDir: path.join(root, "data", "uploads", "plan-sales"),
    /** 仅用于兼容读取旧版落盘快照；新上传不再写该文件。 */
    jsonPath: path.join(root, "data", "sales-plans", "2027.json"),
  }
}

export function safeUploadName(sha256: string, now = Date.now()) {
  const stamp = new Date(now).toISOString().replace(/[-:.TZ]/g, "").slice(0, 14)
  return `plan-sales-${PLAN_YEAR}-${stamp}-${sha256.slice(0, 12)}.xlsx`
}

export type SaveSalesPlanInput = {
  bytes: Uint8Array
  originalName: string
  uploadedBy: string
}

async function upsertSalesPlanSnapshot(saved: SalesPlanData): Promise<void> {
  const dataJson = JSON.stringify(saved)
  await prisma.salesPlanSnapshot.upsert({
    where: { year: PLAN_YEAR },
    create: {
      year: PLAN_YEAR,
      dataJson,
      originalName: saved.originalName,
      sha256: saved.sha256,
      uploadedBy: saved.uploadedBy,
      uploadedAt: saved.uploadedAt,
    },
    update: {
      dataJson,
      originalName: saved.originalName,
      sha256: saved.sha256,
      uploadedBy: saved.uploadedBy,
      uploadedAt: saved.uploadedAt,
      savedAt: new Date(),
    },
  })
}

function parseSavedSalesPlan(text: string): SalesPlanData | null {
  try {
    const parsed = JSON.parse(text)
    const valid = validateSavedSalesPlan(parsed)
    if (!valid) {
      console.warn("[plan-sales] 已保存的 2027 销售计划内容不完整或格式不正确，回退到内置默认销量/消耗量")
      return null
    }
    return valid
  } catch (error) {
    console.warn(
      "[plan-sales] 已保存的 2027 销售计划文件损坏，回退到内置默认销量/消耗量：" +
        (error instanceof Error ? error.message : String(error))
    )
    return null
  }
}

export async function saveSalesPlan(
  input: SaveSalesPlanInput,
  root = salesPlanRootDir()
): Promise<{ saved: SalesPlanData; preview: SalesPlanPreview }> {
  const { uploadDir } = salesPlanPaths(root)
  const originalName = path.basename(input.originalName || "销售计划.xlsx")
  const preview = parseSalesPlanXlsx(input.bytes, {
    originalName,
    size: input.bytes.byteLength,
  })
  const sha256 = createHash("sha256").update(input.bytes).digest("hex")
  const saved: SalesPlanData = {
    version: 1,
    year: PLAN_YEAR,
    originalName,
    sha256,
    uploadedAt: new Date().toISOString(),
    uploadedBy: input.uploadedBy,
    categories: previewToCategories(preview),
  }

  await mkdir(uploadDir, { recursive: true })
  const uploadPath = path.join(uploadDir, safeUploadName(sha256))
  await writeFile(uploadPath, input.bytes)
  await upsertSalesPlanSnapshot(saved)

  return { saved, preview }
}

/** 读取已保存的销售计划（优先 SQLite，兼容旧 JSON）；缺失/损坏时 warn 并返回 null。 */
export async function loadSavedSalesPlan(
  root = salesPlanRootDir()
): Promise<SalesPlanData | null> {
  let dataJson: string | null = null
  try {
    const row = await prisma.salesPlanSnapshot.findUnique({
      where: { year: PLAN_YEAR },
      select: { dataJson: true },
    })
    dataJson = row?.dataJson ?? null
  } catch (error) {
    console.warn("[plan-sales] 读取数据库中的 2027 销售计划失败，尝试兼容旧文件：", error)
  }
  if (dataJson) return parseSavedSalesPlan(dataJson)

  // 兼容旧版 data/sales-plans/2027.json：首次读到即幂等回写库，之后可删除旧文件
  const { jsonPath } = salesPlanPaths(root)
  let legacy: string
  try {
    // ⛔ turbopackIgnore：运行期数据卷文件，不纳入 build 文件追踪。
    legacy = await readFile(/* turbopackIgnore: true */ jsonPath, "utf8")
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code
    console.warn(
      code === "ENOENT"
        ? "[plan-sales] 未找到已保存的 2027 销售计划，回退到内置默认销量/消耗量"
        : "[plan-sales] 读取已保存的 2027 销售计划失败，回退到内置默认销量/消耗量：" +
            (error instanceof Error ? error.message : String(error))
    )
    return null
  }
  const saved = parseSavedSalesPlan(legacy)
  if (!saved) return null
  try {
    await upsertSalesPlanSnapshot(saved)
    console.info("[plan-sales] 已将旧版 2027 销售计划 JSON 迁移至 SQLite sales_plan_snapshots")
  } catch (error) {
    console.warn("[plan-sales] 旧版销售计划回写数据库失败（不影响本次读取）：", error)
  }
  return saved
}
