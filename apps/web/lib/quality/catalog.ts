/**
 * 质量分析 · 参照标准与最近批次（getMaterialStandard / qualityRecentBatches）。
 * 自 lib/quality-data.ts 拆出（2026-12-21）。
 */
import { prisma } from "../db"
import { batchKey, isExternalBatch } from "./aggregate"

// ── 参照标准 ────────────────────────────────────────────────────────────────
// 标准知识库还没迁到新后端，这一步读老采购中心的 /api/standards/by-material
// （核心词匹配，与老版详情页同一接口、同一口径）。取不到就返回 null，
// 页面上如实显示「未匹配到知识库标准」，不猜。

export type MaterialStandard = {
  standardNo: string
  materialName: string
}

/**
 * 按物料查标准号（质量明细页「参照标准」）。
 * 2026-11-30：改读本地 material_standard，不再代理老系统。
 * 口径与 /api/standards/by-material 一致：先精确，再退化到去规格的包含匹配。
 */
export async function getMaterialStandard(
  material: string
): Promise<MaterialStandard | null> {
  const name = String(material ?? "").trim()
  if (!name) return null

  const exact = await prisma.materialStandard.findFirst({
    where: { materialName: name, status: "active" },
    select: { standardNo: true, materialName: true },
  })
  if (exact) {
    return {
      standardNo: exact.standardNo || "—",
      materialName: exact.materialName || name,
    }
  }

  const core = name
    .replace(/[（(][^）)]*[）)]/g, "")
    .replace(/[A-Za-z0-9\s./-]+$/g, "")
    .trim()
  const fuzzy = await prisma.materialStandard.findFirst({
    where: {
      status: "active",
      OR: [
        { materialName: { contains: core || name } },
        { grade: { contains: name } },
      ],
    },
    select: { standardNo: true, materialName: true },
  })
  if (!fuzzy) return null
  return {
    standardNo: fuzzy.standardNo || "—",
    materialName: fuzzy.materialName || name,
  }
}

// ── 同一物料的近期批次 ──────────────────────────────────────────────────────
// 明细页的上下文：这次不合格是个例还是这批货普遍如此。取不到就空数组，
// 页面不显示这块，不编数据。

export type RecentBatch = {
  entrustNo: string
  testDate: string
  verdict: string
}

export async function qualityRecentBatches(material: string, limit = 6) {
  const name = String(material ?? "").trim()
  if (!name) return { ok: true, rows: [] as RecentBatch[] }

  const found = await prisma.qualityTest.findMany({
    where: { sampleName: name, staleAt: null, month: { not: "" } },
    select: {
      entrustNo: true,
      testDate: true,
      labVerdict: true,
      verdict: true,
    },
    orderBy: { testDate: "desc" },
    take: 400,
  })

  const seen = new Set<string>()
  const rows: RecentBatch[] = []
  for (const row of found) {
    // 送样编码 S 结尾的实验批不进列表，与统计口径一致。
    if (isExternalBatch(row.entrustNo)) continue
    const key = batchKey(row.entrustNo)
    if (!key || seen.has(key)) continue
    seen.add(key)
    rows.push({
      entrustNo: key,
      testDate: row.testDate,
      verdict: String(row.labVerdict || row.verdict || "").trim(),
    })
    if (rows.length >= Math.min(50, Math.max(1, limit))) break
  }
  return { ok: true, rows }
}

export async function getRecentBatches(
  material: string,
  limit = 6
): Promise<RecentBatch[]> {
  const data = await qualityRecentBatches(material, limit)
  return data.rows
}
