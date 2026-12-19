// 一次性导入老项目的标准知识库到新后端。
//
// 搬两张：material_standards(126) + standard_docs(9)。
// 口径：
// - 全字段原样搬，raw_vision_output 是视觉解析 JSON 原文，不解析、不重排
//   （详情页优先用它渲染化学成分/粒度表，解析失败才退回纯文本字段）。
// - 126 条标准全部有 doc_id，9 份原件被多条标准共用（同一份 PDF 的指定页码）。
// - 原件文件本体在 老项目 uploads/standards/ 下，这里只搬路径。
//
// 重跑先清空这两张表。

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { PrismaClient } from '@prisma/client'

const here = dirname(fileURLToPath(import.meta.url))
const apiDir = resolve(here, '..')
for (const line of readFileSync(resolve(apiDir, '.env'), 'utf8').split('\n')) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
}

const SRC =
  process.env.OLD_PROCUREMENT_DB ??
  './data.prod.sqlite'

const old = new DatabaseSync(SRC, { readOnly: true })
const str = (v) => (v == null ? '' : String(v))
const int = (v) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n) : 0
}
const num = (v) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null
}

const prisma = new PrismaClient()

const docs = old
  .prepare(
    `SELECT id, title, filename, original_name, uploaded_at, sha256
     FROM standard_docs ORDER BY id`
  )
  .all()
  .map((r) => ({
    id: int(r.id),
    title: str(r.title),
    filename: str(r.filename),
    originalName: str(r.original_name),
    uploadedAt: str(r.uploaded_at),
    sha256: str(r.sha256),
  }))
  .filter((r) => r.id > 0)

const standards = old
  .prepare(
    `SELECT id, standard_no, material_name, grade, category, subcategory, status,
            replaces, effective_date, updated_at, applicable_scope, remark,
            mechanical, tolerance, dimension, other_indicators, chem_composition,
            particle_size, raw_vision_output, doc_id, doc_page
     FROM material_standards ORDER BY id`
  )
  .all()
  .map((r) => ({
    id: int(r.id),
    standardNo: str(r.standard_no),
    materialName: str(r.material_name).trim(),
    grade: str(r.grade),
    category: str(r.category),
    subcategory: str(r.subcategory),
    status: str(r.status) || 'active',
    replaces: str(r.replaces),
    effectiveDate: str(r.effective_date),
    updatedAt: str(r.updated_at),
    applicableScope: str(r.applicable_scope),
    remark: str(r.remark),
    mechanical: str(r.mechanical),
    tolerance: str(r.tolerance),
    dimension: str(r.dimension),
    otherIndicators: str(r.other_indicators),
    chemComposition: str(r.chem_composition),
    particleSize: str(r.particle_size),
    rawVisionOutput: str(r.raw_vision_output),
    docId: num(r.doc_id),
    docPage: str(r.doc_page),
  }))
  .filter((r) => r.id > 0 && r.materialName)

console.log(`old: standards ${standards.length}, docs ${docs.length}`)

await prisma.materialStandard.deleteMany()
await prisma.standardDoc.deleteMany()
await prisma.standardDoc.createMany({ data: docs })
await prisma.materialStandard.createMany({ data: standards })

const [s, d] = await Promise.all([
  prisma.materialStandard.count(),
  prisma.standardDoc.count(),
])
const withVision = await prisma.materialStandard.count({
  where: { rawVisionOutput: { not: '' } },
})
const active = await prisma.materialStandard.count({ where: { status: 'active' } })
console.log(
  `done: standard ${s}（生效 ${active}，带视觉解析 ${withVision}）, doc ${d}`
)
await prisma.$disconnect()
