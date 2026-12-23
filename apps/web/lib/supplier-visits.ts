import fs from "node:fs"
import path from "node:path"

import { prisma } from "@/lib/db"

/**
 * 考察报告取数：直读 supplier_visit / supplier_visit_photo / supplier_doc。
 *
 * 口径（全部实测自新版库，不用估算）：
 * - 供应商 269 家，定点看 supplier.status
 * - 资质到期只算未被替代的证件（superseded_at 为空），已替代的旧证
 *   单独计数并标注不计入；算进去会多出 2 张
 * - 考察报告 10 篇、现场照片 119 张（supplier_visit_photo 行数，不是文件数）
 * - 报告正文四字段合并成一条流：background → overview → site_situation → conclusion。
 *   四个字段内容互相包含（有的把整篇塞进 conclusion），所以不按字段加小标题，
 *   只保留正文里本来就有的「第一节 / 一、」这类小标题。
 * - 照片文件按 data/uploads/<filename> 找；本地可能没有文件，调用方必须按
 *   exists 渲染占位，不要伪造图片。
 */

export const VISIT_UPLOAD_ROOT = path.join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads")

export interface VisitListRow {
  id: number
  visitDate: string
  supplier: string
  title: string
  /** 标题去掉供应商名后的部分，如「实地考察报告」；去不掉就用整条标题 */
  theme: string
  personnel: string
  photoCount: number
  /** 正文首段截断，390 卡片用 */
  summary: string
}

export interface VisitListStats {
  supplierTotal: number
  designated: number
  nonDesignated: number
  certExpiring: number
  /** 已被替代、且到期日已过的旧证，只用于说明「不计入」 */
  certSupersededExpired: number
  certCovering: number
  visitTotal: number
  photoTotal: number
  /** 新版没有供应商申请流程，此值恒为 0，卡片上要标注 */
  pendingApplications: number
  /** 有考察报告的供应商家数（去重） */
  coveredSuppliers: number
  /** 最近一篇考察的日期与供应商；库里没有报告时为空串 */
  latestVisitDate: string
  latestVisitSupplier: string
  /** 最近一篇考察距今天数（按日期差向下取整）；无报告为 null */
  latestVisitGapDays: number | null
}

export interface VisitListData {
  stats: VisitListStats
  rows: VisitListRow[]
}

export type BodyBlock = { kind: "h3" | "p"; text: string }

export interface VisitPhotoView {
  id: number
  caption: string
  /** 文件确实存在才渲染图片；否则前端画占位并标注 */
  exists: boolean
  src: string
}

export interface VisitDetail {
  id: number
  visitDate: string
  supplier: string
  title: string
  theme: string
  personnel: string
  filename: string
  uploadedAt: string
  body: BodyBlock[]
  photos: VisitPhotoView[]
  others: VisitListRow[]
}

/** 正文里的字段名单独成行时丢掉，避免出现「考察背景」这种标签段 */
const LABEL_ONLY =
  /^(考察背景|背景|企业概况|企业简介|公司概况|现场情况|现场考察情况|考察情况|考察结论|结论)[:：]?$/

/** 正文内小标题：第一节 / 一、 / （一） */
const HEADING = /^(第[一二三四五六七八九十百]+[节部分章]|[一二三四五六七八九十]+、|（[一二三四五六七八九十]+）)/

export function reportTheme(title: string, supplier: string) {
  const clean = (title ?? "").trim()
  const name = (supplier ?? "").trim()
  if (!clean) return "考察报告"
  if (name && clean.includes(name)) {
    const rest = clean.replace(name, "").trim()
    if (rest) return rest
  }
  return clean
}

/** 四字段合并成一条正文流，只按空行分段、识别正文内小标题 */
export function mergeVisitBody(fields: {
  background: string
  overview: string
  siteSituation: string
  conclusion: string
}): BodyBlock[] {
  const blocks: BodyBlock[] = []
  const seen = new Set<string>()
  for (const raw of [fields.background, fields.overview, fields.siteSituation, fields.conclusion]) {
    const lines = String(raw ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    for (const line of lines) {
      if (LABEL_ONLY.test(line)) continue
      if (seen.has(line)) continue
      seen.add(line)
      blocks.push({ kind: HEADING.test(line) ? "h3" : "p", text: line })
    }
  }
  return blocks
}

function firstParagraph(fields: {
  background: string
  overview: string
  siteSituation: string
  conclusion: string
}) {
  for (const raw of [fields.background, fields.overview, fields.siteSituation, fields.conclusion]) {
    const first = String(raw ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && !LABEL_ONLY.test(line))
    if (first) return first.length > 64 ? `${first.slice(0, 64)}…` : first
  }
  return ""
}

export function isExpired(expiryDate: string, now = Date.now()) {
  const time = Date.parse(expiryDate ?? "")
  return !Number.isNaN(time) && time < now
}

function photoSrc(filename: string) {
  return `/api/suppliers/visit-photo?file=${encodeURIComponent(filename)}`
}

export function visitPhotoExists(filename: string) {
  if (!filename) return false
  const root = path.resolve(VISIT_UPLOAD_ROOT)
  const target = path.resolve(root, filename)
  if (!(target === root || target.startsWith(root + path.sep))) return false
  try {
    return fs.statSync(target).isFile()
  } catch {
    return false
  }
}

export async function getVisitList(): Promise<VisitListData> {
  const [suppliers, designated, visits, photoGroups, docs] = await Promise.all([
    prisma.supplier.count(),
    prisma.supplier.count({ where: { status: "已定点" } }),
    prisma.supplierVisit.findMany({
      orderBy: [{ visitDate: "desc" }, { id: "desc" }],
      select: {
        id: true,
        visitDate: true,
        supplier: true,
        title: true,
        personnel: true,
        background: true,
        overview: true,
        siteSituation: true,
        conclusion: true,
      },
    }),
    prisma.supplierVisitPhoto.groupBy({ by: ["reportId"], _count: { _all: true } }),
    prisma.supplierDoc.findMany({
      where: { docKind: "cert" },
      select: { expiryDate: true, supersededAt: true, supplierId: true },
    }),
  ])

  const photoCount = new Map(photoGroups.map((group) => [group.reportId, group._count._all]))
  const now = Date.now()

  const rows: VisitListRow[] = visits.map((visit) => ({
    id: visit.id,
    visitDate: visit.visitDate,
    supplier: visit.supplier,
    title: visit.title,
    theme: reportTheme(visit.title, visit.supplier),
    personnel: visit.personnel,
    photoCount: photoCount.get(visit.id) ?? 0,
    summary: firstParagraph(visit),
  }))

  const validPercentDocs = docs.filter((doc) => !doc.supersededAt)
  const stats: VisitListStats = {
    supplierTotal: suppliers,
    designated,
    nonDesignated: suppliers - designated,
    certExpiring: validPercentDocs.filter((doc) => isExpired(doc.expiryDate ?? "", now)).length,
    certSupersededExpired: docs.filter(
      (doc) => Boolean(doc.supersededAt) && isExpired(doc.expiryDate ?? "", now)
    ).length,
    certCovering: new Set(validPercentDocs.map((doc) => doc.supplierId)).size,
    visitTotal: visits.length,
    photoTotal: photoGroups.reduce((sum, group) => sum + group._count._all, 0),
    pendingApplications: 0,
    coveredSuppliers: new Set(visits.map((visit) => visit.supplier)).size,
    latestVisitDate: rows[0]?.visitDate ?? "",
    latestVisitSupplier: rows[0]?.supplier ?? "",
    latestVisitGapDays:
      rows[0]?.visitDate && !Number.isNaN(Date.parse(rows[0].visitDate))
        ? Math.max(0, Math.floor((now - Date.parse(rows[0].visitDate)) / 86_400_000))
        : null,
  }

  return { stats, rows }
}

export async function getVisitDetail(id: number): Promise<VisitDetail | null> {
  const visit = await prisma.supplierVisit.findUnique({ where: { id } })
  if (!visit) return null

  const [photos, others] = await Promise.all([
    prisma.supplierVisitPhoto.findMany({
      where: { reportId: id },
      orderBy: [{ id: "asc" }],
    }),
    prisma.supplierVisit.findMany({
      where: { supplier: visit.supplier, id: { not: id } },
      orderBy: [{ visitDate: "desc" }, { id: "desc" }],
      select: {
        id: true,
        visitDate: true,
        supplier: true,
        title: true,
        personnel: true,
        conclusion: true,
      },
    }),
  ])

  return {
    id: visit.id,
    visitDate: visit.visitDate,
    supplier: visit.supplier,
    title: visit.title,
    theme: reportTheme(visit.title, visit.supplier),
    personnel: visit.personnel,
    filename: visit.filename,
    uploadedAt: visit.uploadedAt,
    body: mergeVisitBody({
      background: visit.background,
      overview: visit.overview,
      siteSituation: visit.siteSituation,
      conclusion: visit.conclusion,
    }),
    photos: photos.map((photo) => ({
      id: photo.id,
      caption: photo.caption,
      exists: visitPhotoExists(photo.filename),
      src: photoSrc(photo.filename),
    })),
    others: others.map((other) => ({
      id: other.id,
      visitDate: other.visitDate,
      supplier: other.supplier,
      title: other.title,
      theme: reportTheme(other.title, other.supplier),
      personnel: other.personnel,
      photoCount: 0,
      summary: "",
    })),
  }
}
