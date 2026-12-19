// 一次性导入老项目的供应商档案到新后端。
//
// 搬 5 张：suppliers(269) / supplier_origins(396) / supplier_docs(18) /
// visit_reports(10) / visit_photos(119)。
//
// 口径：
// - 全部字段原文照搬，不做清洗、不合并重名（老库无重名，实测 0 条）。
// - 不在迁移里做外键约束：考察报告有 4 份、产地有 26 个供应商名不在档案表，
//   老系统本来就允许这种「先有考察、后有档案」，加约束会把它们挤掉。
// - 附件文件（营业执照、现场照片）只搬路径，文件本体在老的 uploads/ 目录。
//   实测本机老项目里 docs 18 个只有 2 个文件在、photos 119 张全不在 —— 完整
//   附件在生产机的 uploads 下，要单独拷。
//
// 重跑先清空这 5 张表。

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

const OLD_DB =
  process.env.OLD_PROCUREMENT_DB ??
  './data.sqlite'

const old = new DatabaseSync(OLD_DB, { readOnly: true })
const str = (v) => (v == null ? '' : String(v))
const int = (v) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n) : 0
}

const prisma = new PrismaClient()

const suppliers = old
  .prepare(
    `SELECT id, name, contact, category, rating, lead_time, status, designated,
            materials, address, phone
     FROM suppliers ORDER BY id`
  )
  .all()
  .map((r) => ({
    id: int(r.id),
    name: str(r.name).trim(),
    contact: str(r.contact),
    category: str(r.category),
    rating: int(r.rating),
    leadTime: str(r.lead_time),
    status: str(r.status),
    designated: str(r.designated),
    materials: str(r.materials),
    address: str(r.address),
    phone: str(r.phone),
  }))
  .filter((r) => r.id > 0 && r.name)

const origins = old
  .prepare(
    `SELECT supplier_name, origin, src, cnt, last_month, updated_at
     FROM supplier_origins ORDER BY supplier_name, origin`
  )
  .all()
  .map((r) => ({
    supplierName: str(r.supplier_name).trim(),
    origin: str(r.origin).trim(),
    src: str(r.src),
    cnt: int(r.cnt),
    lastMonth: str(r.last_month),
    updatedAt: str(r.updated_at),
  }))
  .filter((r) => r.supplierName && r.origin)

const docs = old
  .prepare(
    `SELECT id, supplier_id, type, name, issued_date, expiry_date, note, filename,
            uploaded_at, doc_kind, superseded_at
     FROM supplier_docs ORDER BY id`
  )
  .all()
  .map((r) => ({
    id: int(r.id),
    supplierId: int(r.supplier_id),
    type: str(r.type),
    name: str(r.name),
    issuedDate: str(r.issued_date),
    expiryDate: str(r.expiry_date),
    note: str(r.note),
    filename: str(r.filename),
    uploadedAt: str(r.uploaded_at),
    docKind: str(r.doc_kind),
    supersededAt: str(r.superseded_at),
  }))
  .filter((r) => r.id > 0)

const visits = old
  .prepare(
    `SELECT id, visit_date, supplier, title, conclusion, rating, filename,
            uploaded_at, visit_time, personnel, background, overview, site_situation
     FROM visit_reports ORDER BY id`
  )
  .all()
  .map((r) => ({
    id: int(r.id),
    visitDate: str(r.visit_date),
    supplier: str(r.supplier).trim(),
    title: str(r.title),
    conclusion: str(r.conclusion),
    rating: int(r.rating),
    filename: str(r.filename),
    uploadedAt: str(r.uploaded_at),
    visitTime: str(r.visit_time),
    personnel: str(r.personnel),
    background: str(r.background),
    overview: str(r.overview),
    siteSituation: str(r.site_situation),
  }))
  .filter((r) => r.id > 0)

const photos = old
  .prepare(`SELECT id, report_id, filename, caption FROM visit_photos ORDER BY id`)
  .all()
  .map((r) => ({
    id: int(r.id),
    reportId: int(r.report_id),
    filename: str(r.filename),
    caption: str(r.caption),
  }))
  .filter((r) => r.id > 0)

console.log(
  `old: suppliers ${suppliers.length}, origins ${origins.length}, docs ${docs.length}, ` +
    `visits ${visits.length}, photos ${photos.length}`
)

// 先删子表再删主表，避免将来加外键时顺序出错。
await prisma.supplierVisitPhoto.deleteMany()
await prisma.supplierVisit.deleteMany()
await prisma.supplierDoc.deleteMany()
await prisma.supplierOrigin.deleteMany()
await prisma.supplier.deleteMany()

const chunk = 500
const push = async (model, data, label) => {
  for (let i = 0; i < data.length; i += chunk) {
    await model.createMany({ data: data.slice(i, i + chunk) })
  }
  console.log(`  ${label}: ${data.length}`)
}

await push(prisma.supplier, suppliers, 'supplier')
await push(prisma.supplierOrigin, origins, 'supplier_origin')
await push(prisma.supplierDoc, docs, 'supplier_doc')
await push(prisma.supplierVisit, visits, 'supplier_visit')
await push(prisma.supplierVisitPhoto, photos, 'supplier_visit_photo')

const [s, o, d, v, p] = await Promise.all([
  prisma.supplier.count(),
  prisma.supplierOrigin.count(),
  prisma.supplierDoc.count(),
  prisma.supplierVisit.count(),
  prisma.supplierVisitPhoto.count(),
])
console.log(`done: supplier ${s}, origin ${o}, doc ${d}, visit ${v}, photo ${p}`)
await prisma.$disconnect()
