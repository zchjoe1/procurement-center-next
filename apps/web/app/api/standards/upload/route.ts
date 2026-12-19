import { createHash, randomUUID } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"

import { NextRequest, NextResponse } from "next/server"

import { requireAdmin } from "@/lib/require-admin"
import { prisma } from "@/lib/db"
import {
  classifyCategory,
  conflictLevel,
  matchSubcategory,
  mergeSupplement,
  normMatName,
  normNo,
} from "@/lib/standards-upload"

/**
 * 标准上传（管理员专属）。
 *
 * 链路照老项目 routes/standards.js 的 POST /api/standards/upload：
 * admin 闸门 → multipart → 物料名必填 → 品类兜底 → 原件按 sha256 去重落盘
 * ⛔ 品类来自表单，落盘前必须过 safeCategoryDir：绝对路径 / .. / 空字节一律拒绝，
 *    resolve 后还要在标准目录内，否则 viewer 能把文件写到 public 或任意可写目录。
 * → 标准号冲突分档（未确认不入库）→ 版本替换确认 → 同名物料补充合并 → 新增。
 *
 * ⛔ 老项目「选完 PDF 用视觉模型自动识别字段」那一段没搬：新栈没有
 *    callVisionLLM / pdfjs 通道。这里由前端表单填字段，原件照常留档。
 * ⛔ 只支持 PDF / 图片，其他类型一律 400，不写半成品记录。
 */
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const ROOT = path.join(process.cwd(), "data", "uploads", "standards")
const ALLOWED_EXT = new Set([".pdf", ".jpg", ".jpeg", ".png", ".gif"])
const MAX_BYTES = 20 * 1024 * 1024

/** 上传表单字段 → MaterialStandard 列（老项目 snake_case 原样保留）。 */
const TEXT_FIELDS = [
  "standard_no",
  "grade",
  "subcategory",
  "effective_date",
  "replaces",
  "applicable_scope",
  "remark",
  "mechanical",
  "tolerance",
  "dimension",
  "other_indicators",
  "chem_composition",
  "particle_size",
  "doc_page",
  "raw_vision_output",
] as const

type TextField = (typeof TEXT_FIELDS)[number]

/** 表单 snake_case → Prisma camelCase（create 分支手写映射，update 分支靠这张表）。 */
const PRISMA_FIELD: Record<TextField, string> = {
  standard_no: "standardNo",
  grade: "grade",
  subcategory: "subcategory",
  effective_date: "effectiveDate",
  replaces: "replaces",
  applicable_scope: "applicableScope",
  remark: "remark",
  mechanical: "mechanical",
  tolerance: "tolerance",
  dimension: "dimension",
  other_indicators: "otherIndicators",
  chem_composition: "chemComposition",
  particle_size: "particleSize",
  doc_page: "docPage",
  raw_vision_output: "rawVisionOutput",
}

function text(form: FormData, key: string): string {
  const value = form.get(key)
  return typeof value === "string" ? value.trim() : ""
}

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status })
}

/**
 * 把表单里的 category 收敛成一个安全目录。越界返回 null。
 * 拒绝：绝对路径、任何 .. 段、空字节；resolve 后必须落在 ROOT 之内。
 */
export function safeCategoryDir(raw: string): { dir: string; rel: string } | null {
  const rel = String(raw ?? "").trim() || "未分类"
  if (rel.includes("\0") || path.isAbsolute(rel)) return null
  if (rel.split(/[\\/]+/).some((segment) => segment === "..")) return null
  const dir = path.resolve(ROOT, rel)
  if (!dir.startsWith(ROOT + path.sep)) return null
  return { dir, rel: rel.replace(/\\/g, "/") }
}

export async function POST(request: NextRequest) {
  try {
    // 上传只给管理员：未登录 401、非 admin 403，统一走 requireAdmin。
    const denied = await requireAdmin(request)
    if (denied) return denied

    const contentType = request.headers.get("content-type") ?? ""
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      return fail("请以表单方式提交（multipart/form-data）")
    }

    let form: FormData
    try {
      form = await request.formData()
    } catch {
      return fail("无法解析上传表单")
    }

    const materialName = text(form, "material_name")
    if (!materialName) return fail("请填写物料名称")

    const values = {} as Record<TextField, string>
    for (const key of TEXT_FIELDS) values[key] = text(form, key)

    const standardNo = values.standard_no
    const rawCategory = text(form, "category")
    const category =
      rawCategory || classifyCategory(materialName, `${standardNo} ${values.applicable_scope}`)

    // 类别兜底：库存 raw 物料名优先，关键词兜底次之（同老项目 matchMaterialCategory）。
    const inventoryRows = await prisma.inventoryItem.findMany({
      where: { kind: "raw" },
      select: { code: true, name: true, category: true },
    })
    const subcategory =
      values.subcategory || matchSubcategory(materialName, inventoryRows)

    const now = new Date().toISOString()
    const force = /^(1|true|yes)$/i.test(text(form, "force"))
    const forceReplace = Number(text(form, "force_replace")) || 0

    // ── 原件落盘：先算 sha256，命中已有原件就复用 docId，不重复存文件 ──
    let docId: number | null = null
    const upload = form.get("file")
    if (upload instanceof File && upload.size > 0) {
      const ext = path.extname(upload.name).toLowerCase()
      if (!ALLOWED_EXT.has(ext)) return fail("仅支持 PDF / JPG / PNG / GIF 原件")
      if (upload.size > MAX_BYTES) return fail("原件超过 20 MB，请压缩后重试")

      const buffer = Buffer.from(await upload.arrayBuffer())
      const sha256 = createHash("sha256").update(buffer).digest("hex")
      const reused = await prisma.standardDoc.findFirst({ where: { sha256 } })
      if (reused) {
        docId = reused.id
      } else {
        const safeDir = safeCategoryDir(category)
        if (!safeDir) return fail("品类名称不合法")
        await mkdir(safeDir.dir, { recursive: true })
        const filename = `${Date.now()}-${randomUUID().slice(0, 8)}${ext}`
        await writeFile(path.join(safeDir.dir, filename), buffer)
        const maxDoc = await prisma.standardDoc.aggregate({ _max: { id: true } })
        docId = (maxDoc._max.id ?? 0) + 1
        await prisma.standardDoc.create({
          data: {
            id: docId,
            title: standardNo || materialName,
            filename: `${safeDir.rel}/${filename}`,
            originalName: upload.name,
            uploadedAt: now,
            sha256,
          },
        })
      }
    }

    // ── 标准号冲突：归一化后命中就分档，未确认覆盖绝不入库 ──
    const all = await prisma.materialStandard.findMany({
      select: {
        id: true,
        standardNo: true,
        materialName: true,
        grade: true,
        category: true,
        subcategory: true,
        effectiveDate: true,
        updatedAt: true,
        docId: true,
        status: true,
        applicableScope: true,
        chemComposition: true,
        particleSize: true,
        remark: true,
      },
    })
    const no = normNo(standardNo)
    const duplicate = no ? all.find((row) => normNo(row.standardNo) === no) : null

    if (duplicate && !force) {
      return NextResponse.json({
        ok: false,
        conflict: true,
        level: conflictLevel(duplicate.effectiveDate, values.effective_date),
        existing: {
          id: duplicate.id,
          standard_no: duplicate.standardNo,
          material_name: duplicate.materialName,
          grade: duplicate.grade,
          category: duplicate.category,
          subcategory: duplicate.subcategory,
          effective_date: duplicate.effectiveDate,
          updated_at: duplicate.updatedAt,
        },
        new_effective_date: values.effective_date,
      })
    }

    if (duplicate && force) {
      // 有值的字段覆盖，没填的保留原值（老项目「确认覆盖」的合并策略）。
      const patch: Record<string, string | number | null> = {}
      for (const key of TEXT_FIELDS) {
        if (values[key]) patch[PRISMA_FIELD[key]] = values[key]
      }
      patch.materialName = materialName
      patch.category = category
      patch.subcategory = subcategory
      patch.updatedAt = now
      if (docId !== null) patch.docId = docId
      await prisma.materialStandard.update({
        where: { id: duplicate.id },
        data: patch as never,
      })
      return NextResponse.json({ ok: true, id: duplicate.id, updated: true })
    }

    // ── 版本替换：replaces 命中库里的标准号，要带 force_replace 确认 ──
    const replaceNo = normNo(values.replaces)
    if (replaceNo && !duplicate) {
      const old = all.find(
        (row) => normNo(row.standardNo) === replaceNo && normNo(row.standardNo) !== no
      )
      if (old) {
        if (forceReplace !== old.id) {
          return NextResponse.json({
            ok: false,
            replaceCandidate: {
              oldId: old.id,
              oldNo: old.standardNo,
              oldName: old.materialName,
            },
          })
        }
        await prisma.materialStandard.update({
          where: { id: old.id },
          data: { status: "superseded", updatedAt: now },
        })
      }
    }

    // ── 同名物料补充合并：标准号不同但物料名相同，且确有新增条目 ──
    const matKey = normMatName(materialName)
    const sameMaterial = matKey
      ? all.find(
          (row) =>
            normMatName(row.materialName) === matKey &&
            normNo(row.standardNo) !== no &&
            (!category || !row.category || row.category === category)
        )
      : null
    if (sameMaterial) {
      const chem = mergeSupplement(
        sameMaterial.chemComposition,
        values.chem_composition,
        standardNo
      )
      const particle = mergeSupplement(
        sameMaterial.particleSize,
        values.particle_size,
        standardNo
      )
      if (chem.added || particle.added) {
        const existingMark = `【补充来源：${standardNo || "补充件"}`
        const remark = sameMaterial.remark.includes(existingMark)
          ? sameMaterial.remark
          : [sameMaterial.remark, `【补充来源：${standardNo || "补充件"}｜${now.slice(0, 10)}】`]
              .filter(Boolean)
              .join("\n")
        await prisma.materialStandard.update({
          where: { id: sameMaterial.id },
          data: {
            chemComposition: chem.merged,
            particleSize: particle.merged,
            remark,
            applicableScope: values.applicable_scope || sameMaterial.applicableScope,
            docId: sameMaterial.docId ?? docId,
            updatedAt: now,
          },
        })
        return NextResponse.json({ ok: true, id: sameMaterial.id, merged: true })
      }
      // 没有新增条目 ⇒ 落到正常新增分支（同老项目：hasAdd 才合并）
    }

    // ── 新增 ──
    const maxStandard = await prisma.materialStandard.aggregate({ _max: { id: true } })
    const id = (maxStandard._max.id ?? 0) + 1
    await prisma.materialStandard.create({
      data: {
        id,
        standardNo,
        materialName,
        grade: values.grade,
        category,
        subcategory,
        status: "active",
        replaces: values.replaces,
        effectiveDate: values.effective_date,
        updatedAt: now,
        applicableScope: values.applicable_scope,
        remark: values.remark,
        mechanical: values.mechanical,
        tolerance: values.tolerance,
        dimension: values.dimension,
        otherIndicators: values.other_indicators,
        chemComposition: values.chem_composition,
        particleSize: values.particle_size,
        rawVisionOutput: values.raw_vision_output,
        docPage: values.doc_page,
        docId,
      },
    })
    return NextResponse.json({ ok: true, id, created: true })
  } catch (error) {
    console.error("标准上传失败", error)
    return NextResponse.json(
      { ok: false, error: "上传失败，请稍后重试" },
      { status: 500 }
    )
  }
}
