import { unlink } from "node:fs/promises"
import path from "node:path"

import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { requireAdmin } from "@/lib/require-admin"
import { requireSession } from "@/lib/require-session"

/** 标准原件目录，与 standards/upload、standards/file 同根。 */
const DOC_ROOT = path.join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads", "standards")

/** 删除原件路径围栏：拒绝绝对路径 / .. / 越界，必须在 DOC_ROOT 内。 */
function safeDocFile(raw: string): string | null {
  if (!raw || raw.includes("\0") || path.isAbsolute(raw)) return null
  if (raw.split(/[\\/]+/).some((s) => s === "..")) return null
  const abs = path.resolve(/* turbopackIgnore: true */ DOC_ROOT, raw)
  if (!abs.startsWith(DOC_ROOT + path.sep)) return null
  return abs
}

/**
 * 单条标准：GET 详情（全字段 + 关联原件）；DELETE 删除（用户拍板不做编辑）。
 *
 * ⛔ 写操作 delete 默认关：ALLOW_STANDARD_WRITES 未设置即 503。
 * ⛔ 删除 sha256 共用的原件必须引用计数：无其他标准引用才真删文件。
 */

export const dynamic = "force-dynamic"

function writesEnabled(): boolean {
  return /^(1|true|yes|on)$/i.test(process.env.ALLOW_STANDARD_WRITES ?? "")
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireSession(request)
  if (denied) return denied
  const { id: raw } = await params
  const id = Number(raw)

  // id 必须是正整数：Number("abc") 是 NaN，直接查 Prisma 会抛校验错
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "标准 id 不合法" }, { status: 404 })
  }

  try {
    const row = await prisma.materialStandard.findUnique({ where: { id } })
    if (!row) {
      return NextResponse.json({ error: "标准不存在" }, { status: 404 })
    }

    const doc = row.docId
      ? await prisma.standardDoc.findUnique({ where: { id: row.docId } })
      : null

    return NextResponse.json({ ...row, doc })
  } catch (error) {
    console.error("标准详情查询失败", error)
    return NextResponse.json(
      { error: "标准详情查询失败，请稍后重试" },
      { status: 502 }
    )
  }
}

/**
 * DELETE 删除标准（管理员，写开关默认关）。
 *
 * ⛔ 引用计数防死链：standard_docs 按 sha256 去重、一份整册 PDF 被多条标准共用。
 *    仅当无其他标准引用该 docId 时才删 doc 记录 + 物理原件；否则只删标准记录、保留原件。
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  if (!writesEnabled()) {
    return NextResponse.json(
      { ok: false, error: "标准删除尚未开启（需设置 ALLOW_STANDARD_WRITES=1）" },
      { status: 503 }
    )
  }

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ ok: false, error: "标准 id 不合法" }, { status: 400 })
  }
  const row = await prisma.materialStandard.findUnique({ where: { id } })
  if (!row) {
    return NextResponse.json({ ok: false, error: "标准不存在" }, { status: 404 })
  }

  const actor = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!actor) return NextResponse.json({ ok: false, error: "未登录" }, { status: 401 })

  // 引用计数：除本条外是否还有其他标准引用同一个 doc。
  const docRefCount = row.docId
    ? await prisma.materialStandard.count({ where: { docId: row.docId, id: { not: id } } })
    : 0
  const canDeleteDoc = row.docId != null && docRefCount === 0

  let docFilename = ""
  await prisma.$transaction(async (tx) => {
    await tx.materialStandard.delete({ where: { id } })
    if (canDeleteDoc) {
      const doc = await tx.standardDoc.findUnique({ where: { id: row.docId! } })
      docFilename = doc?.filename ?? ""
      await tx.standardDoc.delete({ where: { id: row.docId! } })
    }
    await tx.auditLog.create({
      data: {
        entity: "standard",
        entityId: String(id),
        action: "delete",
        actorId: actor.id,
        actorName: actor.name || actor.username,
        before: JSON.stringify({
          id,
          standardNo: row.standardNo,
          materialName: row.materialName,
          docId: row.docId,
          docDeleted: canDeleteDoc,
        }),
        after: "{}",
      },
    })
  })

  // 物理文件在事务后删（fs 无法回滚）；失败不影响记录已删。
  if (canDeleteDoc && docFilename) {
    const abs = safeDocFile(docFilename)
    if (abs) {
      try {
        await unlink(abs)
      } catch {
        /* 文件缺失 / 删不掉：记录已删即可 */
      }
    }
  }

  return NextResponse.json({ ok: true, docDeleted: canDeleteDoc })
}
