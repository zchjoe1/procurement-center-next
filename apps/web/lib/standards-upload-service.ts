/**
 * 标准上传落库编排（2026-12-21 自 app/api/standards/upload/route.ts 拆出）。
 *
 * 路由层只剩：管理员鉴权 → multipart 解析 → 调这里 → HTTP 包装。
 * 本模块负责：物料名/品类兜底 → 标准号冲突分档（未确认不入库）
 * → 确认覆盖 → 版本替换确认 → 新增；写库全部包在一个事务里并记审计。
 *
 * ⛔ 品类来自表单，落盘前必须过 safeCategoryDir：绝对路径 / .. / 空字节一律拒绝，
 *    resolve 后还要落在标准目录内，否则能把文件写到 public 或任意可写目录。
 * ⛔ 只支持 PDF / DOCX / 图片，其他类型一律 400，不写半成品记录。
 * ⛔ 原件只在确认要写库时才落盘；事务失败回滚新建的 doc 与文件，不留孤儿。
 * ⛔ 同名不同号一律独立建档（2026-12-22）：不再把识别行追加进已有表格 DSL，
 *    避免破坏表结构、丢新标准元数据或并回已废止版本；版本沿革走 replaces。
 */
import { createHash, randomUUID } from "node:crypto"
import { mkdir, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

import type { Prisma } from "@prisma/client"

import { prisma } from "./db"
import { checkFileSignature } from "./file-signature"
import { hasUncertainCells } from "./std-extract"
import { classifyCategory, conflictLevel, matchSubcategory, normNo } from "./standards-upload"

const ROOT = path.join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads", "standards")
const ALLOWED_EXT = new Set([".pdf", ".docx", ".jpg", ".jpeg", ".png", ".gif"])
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

export type UploadReply = { status: number; body: Record<string, unknown> }

function fail(message: string, status = 400): UploadReply {
  return { status, body: { ok: false, error: message } }
}

const reply = (body: Record<string, unknown>, status = 200): UploadReply => ({ status, body })

/**
 * 把表单里的 category 收敛成一个安全目录。越界返回 null。
 * 拒绝：绝对路径、任何 .. 段、空字节；resolve 后必须落在 ROOT 之内。
 */
export function safeCategoryDir(raw: string): { dir: string; rel: string } | null {
  const rel = String(raw ?? "").trim() || "未分类"
  if (rel.includes("\0") || path.isAbsolute(rel)) return null
  if (rel.split(/[\\/]+/).some((segment) => segment === "..")) return null
  const dir = path.resolve(/* turbopackIgnore: true */ ROOT, rel)
  if (!dir.startsWith(ROOT + path.sep)) return null
  return { dir, rel: rel.replace(/\\/g, "/") }
}

export type UploadActor = { id: number; name: string }

export async function uploadStandard(
  form: FormData,
  actor?: UploadActor
): Promise<UploadReply> {
  const materialName = text(form, "material_name")
  if (!materialName) return fail("请填写物料名称")

  const values = {} as Record<TextField, string>
  for (const key of TEXT_FIELDS) values[key] = text(form, key)

  const standardNo = values.standard_no
  // 大类恒由服务端按原文重算，忽略表单/识别结果里可能带错的 category
  const category = classifyCategory(
    materialName,
    `${standardNo} ${values.applicable_scope} ${values.remark}`
  )

  // 类别兜底：库存 raw 物料名优先，关键词兜底次之（同老项目 matchMaterialCategory）。
  const inventoryRows = await prisma.inventoryItem.findMany({
    where: { kind: "raw" },
    select: { code: true, name: true, category: true },
  })
  const subcategory =
    values.subcategory || matchSubcategory(materialName, inventoryRows)

  // 上传时间：standard_doc 记完整 ISO；标准记录 updated_at 与老数据同口径只写日期 YYYY-MM-DD（按北京时间取日）。
  const now = new Date().toISOString()
  const nowDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
  }).format(new Date())
  const force = /^(1|true|yes)$/i.test(text(form, "force"))
  const forceReplace = Number(text(form, "force_replace")) || 0
  const needReview = hasUncertainCells(values)

  // ── 先校验并读入原件内容；此阶段不落盘，冲突/放弃不产生孤儿文件 ──
  let fileBuffer: Buffer | null = null
  let fileExt = ""
  let sha256 = ""
  const upload = form.get("file")
  // 用鸭子类型而非 instanceof File：Node/undici 与浏览器/jsdom 的 File 原型不同。
  if (upload && typeof upload === "object" && "size" in upload && "arrayBuffer" in upload) {
    const file = upload as File
    if (file.size <= 0) {
      // 空文件视为未上传原件
    } else {
      fileExt = path.extname(file.name).toLowerCase()
      if (!ALLOWED_EXT.has(fileExt)) return fail("仅支持 PDF / DOCX / JPG / PNG / GIF 原件")
      if (file.size > MAX_BYTES) return fail("原件超过 20 MB，请压缩后重试")
      fileBuffer = Buffer.from(await file.arrayBuffer())
      const sig = checkFileSignature(fileBuffer, fileExt)
      if (!sig.ok) return fail(sig.message || "文件内容与扩展名不符")
      sha256 = createHash("sha256").update(fileBuffer).digest("hex")
      if (fileBuffer.length > 0 && !safeCategoryDir(category)) return fail("品类名称不合法")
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
    },
  })
  const no = normNo(standardNo)
  const duplicate = no ? all.find((row) => normNo(row.standardNo) === no) : null

  if (duplicate && !force) {
    return reply({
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

  // ── 版本替换：replaces 命中库里生效中的标准号，要带 force_replace 确认 ──
  let replacedId: number | null = null
  const replaceNo = normNo(values.replaces)
  if (!duplicate && replaceNo) {
    const old = all.find(
      (row) =>
        row.status === "active" &&
        normNo(row.standardNo) === replaceNo &&
        normNo(row.standardNo) !== no
    )
    if (old) {
      if (forceReplace !== old.id) {
        return reply({
          ok: false,
          replaceCandidate: {
            oldId: old.id,
            oldNo: old.standardNo,
            oldName: old.materialName,
          },
        })
      }
      replacedId = old.id
    }
  }

  // ── 确认要写库了才落原件（sha256 去重复用 docId）──
  let createdDocId: number | null = null
  let createdDocPath: string | null = null
  async function ensureDocId(): Promise<number | null> {
    if (!fileBuffer || !sha256) return null
    const reused = await prisma.standardDoc.findFirst({ where: { sha256 } })
    if (reused) return reused.id
    const safeDir = safeCategoryDir(category)
    if (!safeDir) throw new Error("品类名称不合法")
    await mkdir(safeDir.dir, { recursive: true })
    const filename = `${Date.now()}-${randomUUID().slice(0, 8)}${fileExt}`
    const target = path.join(/* turbopackIgnore: true */ safeDir.dir, filename)
    await writeFile(target, fileBuffer)
    try {
      const created = await prisma.standardDoc.create({
        data: {
          title: standardNo || materialName,
          filename: `${safeDir.rel}/${filename}`,
          originalName: (upload as File | null)?.name ?? "",
          uploadedAt: now,
          sha256,
        },
      })
      createdDocId = created.id
      createdDocPath = target
      return created.id
    } catch (e) {
      await unlink(target).catch(() => {})
      throw e
    }
  }
  const docId = await ensureDocId()

  // ── 单事务完成「作废旧版 + 写新版/覆盖 + 审计」，失败回滚文件 ──
  const audit = actor
    ? (tx: Prisma.TransactionClient, payload: {
        entityId: string
        action: string
        before: Record<string, unknown>
        after: Record<string, unknown>
      }) =>
        tx.auditLog.create({
          data: {
            entity: "standard",
            entityId: payload.entityId,
            action: payload.action,
            actorId: actor.id,
            actorName: actor.name,
            before: JSON.stringify(payload.before),
            after: JSON.stringify(payload.after),
          },
        })
    : null

  try {
    if (duplicate && force) {
      // 有值的字段覆盖，没填的保留原值（老项目「确认覆盖」的合并策略）；
      // 明确确认覆盖后恢复生效态，避免覆盖掉已废止标准却仍是废止态。
      const patch: Record<string, string | number | null> = {}
      for (const key of TEXT_FIELDS) {
        if (values[key]) patch[PRISMA_FIELD[key]] = values[key]
      }
      patch.materialName = materialName
      patch.category = category
      patch.subcategory = subcategory
      patch.status = "active"
      patch.updatedAt = nowDate
      if (docId !== null) patch.docId = docId
      await prisma.$transaction(async (tx) => {
        await tx.materialStandard.update({
          where: { id: duplicate.id },
          data: patch as never,
        })
        if (audit) {
          await audit(tx, {
            entityId: String(duplicate.id),
            action: "update",
            before: {
              id: duplicate.id,
              standardNo: duplicate.standardNo,
              materialName: duplicate.materialName,
              status: duplicate.status,
              docId: duplicate.docId,
            },
            after: {
              id: duplicate.id,
              standardNo: standardNo || duplicate.standardNo,
              materialName,
              status: "active",
              docId: docId ?? duplicate.docId,
            },
          })
        }
      })
      return reply({ ok: true, id: duplicate.id, updated: true, needReview })
    }

    const created = await prisma.$transaction(async (tx) => {
      if (replacedId !== null) {
        await tx.materialStandard.update({
          where: { id: replacedId },
          data: { status: "superseded", updatedAt: nowDate },
        })
      }
      const row = await tx.materialStandard.create({
        data: {
          standardNo,
          materialName,
          grade: values.grade,
          category,
          subcategory,
          status: "active",
          replaces: values.replaces,
          effectiveDate: values.effective_date,
          updatedAt: nowDate,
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
      if (audit) {
        await audit(tx, {
          entityId: String(row.id),
          action: replacedId !== null ? "replace" : "create",
          before: replacedId !== null ? { id: replacedId, status: "superseded" } : {},
          after: {
            id: row.id,
            standardNo,
            materialName,
            status: "active",
            replaces: values.replaces,
            docId,
          },
        })
      }
      return row
    })
    return reply({ ok: true, id: created.id, created: true, needReview })
  } catch (e) {
    if (createdDocId !== null) {
      await prisma.standardDoc.delete({ where: { id: createdDocId } }).catch(() => {})
    }
    if (createdDocPath) await unlink(createdDocPath).catch(() => {})
    throw e
  }
}
