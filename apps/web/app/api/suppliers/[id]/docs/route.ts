import { createHash, randomUUID } from "node:crypto"
import { mkdir, readFile, stat, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

import { NextRequest, NextResponse } from "next/server"

import { classifyDocKind } from "@/lib/cert-ocr"
import { prisma } from "@/lib/db"
import { checkFileSignature } from "@/lib/file-signature"
import { requireAdminUser } from "@/lib/require-admin"
import {
  docWritesEnabled,
  MAX_DOC_BYTES,
  normalizeCertName,
  normalizeCertType,
  resolveStoredDoc,
  safeDocPath,
} from "@/lib/supplier-doc-write"

/**
 * 供应商资质证件写入（写操作第二个试点，管理员专属，默认关）。
 *
 * POST multipart：file + type/name/issuedDate/expiryDate/note + docKind
 *   → 权限（401/403，单次查库带出操作者）→ 总开关（503）→ 供应商存在性（404）
 *   → 字段与文件魔数校验（400）→ 原子写盘（wx 防 TOCTOU 覆盖）
 *   → 事务：同供应商 + 同类型旧证直接删除（不留旧记录），新建 supplier_doc + 审计
 *   → 事务成功后删旧原件（路径围栏）；失败自动清理新落盘文件，不留孤儿。
 *
 * ⛔ 供应商从 URL 的 id 取（强制归当前这家），不信任表单里的供应商名——
 *    与老项目「弹窗内上传强制归当前供应商」同口径。
 * ⛔ 新证日期早于同类型旧证时返回 409，不替换、不删旧证（防误传旧证）。
 * ⛔ survey（调查评价表/考察报告）不参与替换，同家可有多份，名称保留原件标题；
 *    但同供应商同内容 survey（按 SHA-256）拒绝重复上传，返回 409 不落盘。
 * ⛔ 过程资料分类以 classifyDocKind 规则为准（OCR 漏判或表单错传 cert 也归 survey）。
 * ⛔ cert 的 name 统一走 normalizeCertName 收敛到规范中文名，列表与归档文件名一致。
 * ⛔ 写开关 ALLOW_SUPPLIER_DOC_WRITES 未设置即关，生产开启须用户单独批准。
 */
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const NO_STORE = { "Cache-Control": "no-store" } as const

function field(form: FormData, key: string): string {
  const v = form.get(key)
  return typeof v === "string" ? v.trim() : ""
}

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status, headers: NO_STORE })
}

function beijingDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(now)
}

function validDate(s: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
}

/** 新证发证/到期明确更早、且另一项不更晚 → 判为误传旧证，拒绝替换。 */
function isOlderCert(
  next: { issuedDate: string; expiryDate: string },
  old: { issuedDate: string; expiryDate: string }
): boolean {
  const ni = validDate(next.issuedDate)
  const oi = validDate(old.issuedDate)
  const ne = validDate(next.expiryDate)
  const oe = validDate(old.expiryDate)
  if (ni && oi && ni < oi && (!ne || !oe || ne <= oe)) return true
  if (ne && oe && ne < oe && (!ni || !oi || ni <= oi)) return true
  return false
}

class CertOlderError extends Error {
  constructor(readonly doc: { type: string; expiryDate: string }) {
    super("新证日期早于现有证件")
  }
}

/** 原子落盘（wx 独占创建），重名依次加 (2)(3)，避免 access+writeFile 的 TOCTOU 竞态。 */
async function writeDocExclusive(
  dir: string,
  baseRel: string,
  ext: string,
  buf: Buffer
): Promise<{ rel: string; abs: string }> {
  const stem = baseRel.slice(0, -ext.length)
  for (let n = 1; n <= 100; n++) {
    const rel = n === 1 ? baseRel : `${stem}(${n})${ext}`
    const abs = path.resolve(dir, path.basename(rel))
    try {
      await writeFile(abs, buf, { flag: "wx" })
      return { rel, abs }
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "EEXIST") continue
      throw error
    }
  }
  const rel = `${stem}-${randomUUID().slice(0, 8)}${ext}`
  const abs = path.resolve(dir, path.basename(rel))
  await writeFile(abs, buf, { flag: "wx" })
  return { rel, abs }
}

/** 同供应商同内容过程资料查重：先按大小过滤，再比 SHA-256；原件缺失跳过不阻断上传。 */
async function findDuplicateSurvey(
  supplierId: number,
  buf: Buffer
): Promise<{ id: number; filename: string } | null> {
  const rows = await prisma.supplierDoc.findMany({
    where: { supplierId, docKind: "survey" },
    select: { id: true, filename: true },
    orderBy: { id: "asc" },
  })
  const sha = createHash("sha256").update(buf).digest("hex")
  for (const row of rows) {
    if (!row.filename) continue
    const abs = resolveStoredDoc(row.filename)
    if (!abs) continue
    try {
      if ((await stat(abs)).size !== buf.length) continue
      const old = await readFile(abs)
      if (createHash("sha256").update(old).digest("hex") === sha) {
        return { id: row.id, filename: row.filename }
      }
    } catch {
      /* 原件丢失或不可读，跳过 */
    }
  }
  return null
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // 1) 权限（先鉴权并拿到操作者，绝不在未登录/非 admin 路径落盘）。
  const auth = await requireAdminUser(request)
  if (!auth.ok) return auth.response
  const actor = auth.user

  // 2) 总开关。
  if (!docWritesEnabled()) {
    return fail("资质上传功能尚未开启（需设置 ALLOW_SUPPLIER_DOC_WRITES=1）", 503)
  }

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return fail("供应商 id 不合法")

  // 3) 供应商存在性（同时取名字用于归档目录）。
  const supplier = await prisma.supplier.findUnique({ where: { id } })
  if (!supplier) return fail("供应商不存在", 404)

  // 4) multipart + 字段校验。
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
  const type = field(form, "type")
  const rawName = field(form, "name")
  if (!type && !rawName) return fail("请填写证书类型或名称")
  const issuedDate = field(form, "issuedDate")
  const expiryDate = field(form, "expiryDate")
  const note = field(form, "note")
  // 过程资料以规则识别为准（如「供方风险识别、分析及应对措施表」），防表单错传 cert 混入资质统计。
  const requestedKind = field(form, "docKind") === "survey" ? "survey" : "cert"
  const docKind =
    requestedKind === "survey" || classifyDocKind(type, rawName, note) === "survey"
      ? "survey"
      : "cert"
  // 标准证件名称收敛到规范叫法（原件标题/OCR 长名不再进入列表与归档文件名）
  const name = docKind === "cert" ? normalizeCertName(type, rawName) : rawName

  // 5) 原件校验 + 原子落盘（可选：允许只登记字段不传文件）。
  // ⛔ 不能用 `upload instanceof File`：Node 22 的 undici FormData 返回的 File
  //    不是全局 File 的实例，判断失败会整段跳过（扩展名不校验、文件不落盘，
  //    静默写一条无原件记录）。用鸭子类型跨 Node 版本稳定识别。
  let filename = ""
  let writtenAbs: string | null = null
  const upload = form.get("file")
  const isFile =
    upload !== null &&
    typeof upload === "object" &&
    "arrayBuffer" in upload &&
    "name" in upload &&
    typeof (upload as File).size === "number" &&
    (upload as File).size > 0
  if (isFile) {
    const file = upload as File
    if (file.size > MAX_DOC_BYTES) return fail("文件超过 20 MB，请压缩后重试")
    const ext = path.extname(file.name).toLowerCase()
    const safe = safeDocPath(supplier.name, name || type, ext)
    if (!safe) return fail("文件类型或名称不合法")
    const buf = Buffer.from(await file.arrayBuffer())
    const sig = checkFileSignature(buf, ext)
    if (!sig.ok) return fail(sig.message || "文件内容与扩展名不符")

    // 同供应商同内容 survey 直接拒绝，避免重复上传生成 (2) 副本；cert 仍走同类型替换。
    const duplicate = docKind === "survey" ? await findDuplicateSurvey(id, buf) : null
    if (duplicate) {
      return fail(`该供应商已上传相同文件（资料 #${duplicate.id}），未重复保存`, 409)
    }

    await mkdir(safe.abs, { recursive: true })
    const written = await writeDocExclusive(safe.abs, safe.rel, ext, buf)
    filename = written.rel
    writtenAbs = written.abs
  }

  // 6) 事务：同供应商+同类型旧证直接删除（不留旧记录），新建 supplier_doc + 审计。
  try {
    const saved = await prisma.$transaction(async (tx) => {
      let replaced: {
        id: number
        type: string
        name: string
        issuedDate: string
        expiryDate: string
        filename: string
      }[] = []
      if (docKind === "cert") {
        const current = await tx.supplierDoc.findMany({
          where: { supplierId: id, docKind: "cert", supersededAt: "" },
          select: {
            id: true,
            type: true,
            name: true,
            issuedDate: true,
            expiryDate: true,
            filename: true,
          },
        })
        const key = normalizeCertType(type)
        replaced = current.filter((d) => normalizeCertType(d.type) === key)
        const older = replaced.find((d) => isOlderCert({ issuedDate, expiryDate }, d))
        if (older) throw new CertOlderError(older)
        if (replaced.length) {
          await tx.supplierDoc.deleteMany({
            where: { id: { in: replaced.map((d) => d.id) } },
          })
        }
      }
      const created = await tx.supplierDoc.create({
        data: {
          supplierId: id,
          type,
          name,
          issuedDate,
          expiryDate,
          note,
          filename,
          docKind,
          uploadedAt: beijingDate(),
          supersededAt: "",
        },
      })
      const after = {
        id: created.id,
        supplierId: id,
        type,
        name,
        issuedDate,
        expiryDate,
        note,
        filename,
        docKind,
      }
      await tx.auditLog.create({
        data: {
          entity: "supplier_doc",
          entityId: String(created.id),
          action: replaced.length ? "replace" : "create",
          actorId: actor.id,
          actorName: actor.name || actor.username,
          before: replaced.length ? JSON.stringify(replaced) : "{}",
          after: JSON.stringify(after),
        },
      })
      return { after, replaced }
    })

    // 事务已提交：删旧原件（走路径围栏，删不掉不影响记录已替换）。
    for (const rel of new Set(saved.replaced.map((d) => d.filename).filter(Boolean))) {
      const abs = resolveStoredDoc(rel)
      if (abs) await unlink(abs).catch(() => {})
    }

    return NextResponse.json(
      {
        ok: true,
        doc: saved.after,
        replaced: saved.replaced.map((d) => ({
          id: d.id,
          type: d.type,
          name: d.name,
          expiryDate: d.expiryDate,
        })),
      },
      { headers: NO_STORE }
    )
  } catch (error) {
    if (writtenAbs) await unlink(writtenAbs).catch(() => {})
    if (error instanceof CertOlderError) {
      return fail(
        `新证日期早于现有「${error.doc.type}」证件（到期 ${error.doc.expiryDate || "未填"}），未替换旧证`,
        409
      )
    }
    throw error
  }
}
