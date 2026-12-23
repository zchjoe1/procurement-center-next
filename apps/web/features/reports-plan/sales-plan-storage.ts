/**
 * 2027 销售计划的服务端存储（数据卷文件，不新增数据库迁移）。
 *
 * - 原件：data/uploads/plan-sales/<安全文件名>.xlsx（原名只进元数据）
 * - 解析结果：data/sales-plans/2027.json（tmp + rename 原子写）
 * - 读取失败/文件缺失/JSON 损坏时返回 null，并 console.warn；调用方回退内置默认值。
 */
import { createHash } from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"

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

export async function saveSalesPlan(
  input: SaveSalesPlanInput,
  root = salesPlanRootDir()
): Promise<{ saved: SalesPlanData; preview: SalesPlanPreview }> {
  const { uploadDir, jsonPath } = salesPlanPaths(root)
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

  await mkdir(path.dirname(jsonPath), { recursive: true })
  const tmpPath = `${jsonPath}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tmpPath, JSON.stringify(saved, null, 2), "utf8")
  await rename(tmpPath, jsonPath)

  return { saved, preview }
}

/** 读取已保存的销售计划；缺失/损坏时 warn 并返回 null（计划回退内置默认值）。 */
export async function loadSavedSalesPlan(
  root = salesPlanRootDir()
): Promise<SalesPlanData | null> {
  const { jsonPath } = salesPlanPaths(root)
  let text: string
  try {
    // ⛔ turbopackIgnore：运行期数据卷文件，不纳入 build 文件追踪。
    text = await readFile(/* turbopackIgnore: true */ jsonPath, "utf8")
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code
    if (code === "ENOENT") {
      console.warn("[plan-sales] 未找到已保存的 2027 销售计划，回退到内置默认销量/消耗量")
    } else {
      console.warn("[plan-sales] 读取已保存的 2027 销售计划失败，回退到内置默认销量/消耗量：", error)
    }
    return null
  }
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
