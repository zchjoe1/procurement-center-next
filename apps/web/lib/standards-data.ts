/**
 * 标准知识库取数（服务端）。
 *
 * 原先 `fetch(QUALITY_API_URL/api/standards*)`，NestJS 后端并入 Next 后直接查
 * Prisma；对应的 route handler 是 /api/standards（客户端详情弹窗等仍需 HTTP 时用）。
 *
 * 列表只取轻字段（不含 rawVisionOutput 大文本），详情才取全量。
 */

import {
  formatStandardDate,
  parseStandard,
  type StandardDetail,
} from "@/features/standards-detail/data"
import { prisma } from "@/lib/db"

export type StandardRow = {
  id: number
  standardNo: string
  materialName: string
  grade: string
  category: string
  subcategory: string
  status: string
  replaces: string
  effectiveDate: string
  updatedAt: string
  docId: number | null
  docPage: string
  /** 有可解析的化学成分表（决定这条标准能否用于来料自动比对）。 */
  hasChem: boolean
}

/** 清单：目前 126 条，一次全量返回，检索/筛选在前端即时做。 */
export async function getStandards(): Promise<StandardRow[]> {
  try {
    const rows = await prisma.materialStandard.findMany({
      orderBy: [{ materialName: "asc" }, { standardNo: "asc" }, { id: "asc" }],
      select: {
        id: true,
        standardNo: true,
        materialName: true,
        grade: true,
        category: true,
        subcategory: true,
        status: true,
        replaces: true,
        effectiveDate: true,
        updatedAt: true,
        docId: true,
        docPage: true,
        chemComposition: true,
      },
    })
    return rows.map(({ chemComposition, ...rest }) => ({
      ...rest,
      updatedAt: formatStandardDate(rest.updatedAt),
      hasChem: chemComposition.trim() !== "",
    }))
  } catch (error) {
    console.error("标准清单查询失败", error)
    return []
  }
}

/** 详情：把库里 camelCase 折成 parseStandard 认识的形状（解析逻辑保持一份）。 */
export async function getStandardDetail(
  id: number
): Promise<StandardDetail | null> {
  if (!Number.isInteger(id) || id <= 0) return null

  try {
    const row = await prisma.materialStandard.findUnique({ where: { id } })
    if (!row) return null

    const doc = row.docId
      ? await prisma.standardDoc.findUnique({ where: { id: row.docId } })
      : null

    return parseStandard({
      id: row.id,
      standard_no: row.standardNo,
      material_name: row.materialName,
      grade: row.grade,
      category: row.category,
      subcategory: row.subcategory,
      status: row.status,
      replaces: row.replaces,
      effective_date: row.effectiveDate,
      updated_at: row.updatedAt,
      applicable_scope: row.applicableScope,
      remark: row.remark,
      mechanical: row.mechanical,
      tolerance: row.tolerance,
      dimension: row.dimension,
      other_indicators: row.otherIndicators,
      chem_composition: row.chemComposition,
      particle_size: row.particleSize,
      raw_vision_output: row.rawVisionOutput,
      doc_id: row.docId ? Number(row.docId) : null,
      doc_page: row.docPage,
      filename: doc?.filename ?? "",
      original_name: doc?.originalName ?? "",
    })
  } catch (error) {
    console.error("标准详情查询失败", error)
    return null
  }
}
