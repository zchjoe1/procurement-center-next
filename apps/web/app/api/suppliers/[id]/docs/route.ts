import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"

import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { requireAdmin } from "@/lib/require-admin"
import {
  docWritesEnabled,
  MAX_DOC_BYTES,
  safeDocPath,
} from "@/lib/supplier-doc-write"

/**
 * 供应商资质证件写入（写操作第二个试点，管理员专属，默认关）。
 *
 * POST multipart：file + type/name/issuedDate/expiryDate/note + docKind
 *   → 权限（401/403）→ 总开关（503）→ 供应商存在性（404）→ 字段校验（400）
 *   → 原件按「suppliers/<供应商>/<证书名>.<ext>」落盘 → 事务写 supplier_doc + 审计（200）
 *
 * ⛔ 供应商从 URL 的 id 取（强制归当前这家），不信任表单里的供应商名——
 *    与老项目「弹窗内上传强制归当前供应商」同口径。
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

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // 1) 权限。
  const denied = await requireAdmin(request)
  if (denied) return denied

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
  const name = field(form, "name")
  if (!type && !name) return fail("请填写证书类型或名称")
  const issuedDate = field(form, "issuedDate")
  const expiryDate = field(form, "expiryDate")
  const note = field(form, "note")
  const docKind = field(form, "docKind") === "survey" ? "survey" : "cert"

  // 5) 原件落盘（可选：允许只登记字段不传文件）。
  // ⛔ 不能用 `upload instanceof File`：Node 22 的 undici FormData 返回的 File
  //    不是全局 File 的实例，判断失败会整段跳过（扩展名不校验、文件不落盘，
  //    静默写一条无原件记录）。用鸭子类型跨 Node 版本稳定识别。
  let filename = ""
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
    await mkdir(safe.abs, { recursive: true })
    // 重名加 (2)(3)，避免覆盖同供应商同名证书。
    let rel = safe.rel
    let n = 1
    while (true) {
      const abs = path.resolve(safe.abs, path.basename(rel))
      try {
        const { access } = await import("node:fs/promises")
        await access(abs)
        const base = safe.rel.slice(0, -(ext.length))
        rel = `${base}(${++n})${ext}`
      } catch {
        break
      }
    }
    await writeFile(path.resolve(safe.abs, path.basename(rel)), Buffer.from(await file.arrayBuffer()))
    filename = rel
  }

  // 6) 审计操作者。
  const actor = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!actor) return fail("未登录", 401)

  // 7) 事务：supplier_doc id 手动取 max+1（表无自增）+ 审计。
  const saved = await prisma.$transaction(async (tx) => {
    const max = await tx.supplierDoc.aggregate({ _max: { id: true } })
    const docId = (max._max.id ?? 0) + 1
    const after = {
      id: docId,
      supplierId: id,
      type,
      name,
      issuedDate,
      expiryDate,
      note,
      filename,
      docKind,
    }
    await tx.supplierDoc.create({
      data: {
        id: docId,
        supplierId: id,
        type,
        name,
        issuedDate,
        expiryDate,
        note,
        filename,
        docKind,
        uploadedAt: new Date().toISOString().slice(0, 10),
        supersededAt: "",
      },
    })
    await tx.auditLog.create({
      data: {
        entity: "supplier_doc",
        entityId: String(docId),
        action: "create",
        actorId: actor.id,
        actorName: actor.name || actor.username,
        before: "{}",
        after: JSON.stringify(after),
      },
    })
    return after
  })

  return NextResponse.json({ ok: true, doc: saved }, { headers: NO_STORE })
}
