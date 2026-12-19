import { unlink } from "node:fs/promises"

import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { requireAdmin } from "@/lib/require-admin"
import { docWritesEnabled, resolveStoredDoc } from "@/lib/supplier-doc-write"

/**
 * 删除供应商资质证件（管理员专属，默认关）。
 *
 * 删库记录 + 审计；有原件且路径通过围栏才删文件（删不掉文件不影响记录删除）。
 * ⛔ 文件删除走 resolveStoredDoc 围栏，绝对路径 / .. 越界一律不删。
 */
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const NO_STORE = { "Cache-Control": "no-store" } as const

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status, headers: NO_STORE })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; docId: string }> }
) {
  const denied = await requireAdmin(request)
  if (denied) return denied
  if (!docWritesEnabled()) {
    return fail("资质删除功能尚未开启（需设置 ALLOW_SUPPLIER_DOC_WRITES=1）", 503)
  }

  const { id: rawId, docId: rawDocId } = await params
  const supplierId = Number(rawId)
  const docId = Number(rawDocId)
  if (!Number.isInteger(supplierId) || supplierId <= 0) return fail("供应商 id 不合法")
  if (!Number.isInteger(docId) || docId <= 0) return fail("证件 id 不合法")

  const doc = await prisma.supplierDoc.findUnique({ where: { id: docId } })
  if (!doc || doc.supplierId !== supplierId) return fail("证件不存在", 404)

  const actor = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!actor) return fail("未登录", 401)

  const after = {
    id: doc.id,
    supplierId: doc.supplierId,
    type: doc.type,
    name: doc.name,
  }
  await prisma.$transaction([
    prisma.supplierDoc.delete({ where: { id: docId } }),
    prisma.auditLog.create({
      data: {
        entity: "supplier_doc",
        entityId: String(docId),
        action: "delete",
        actorId: actor.id,
        actorName: actor.name || actor.username,
        before: JSON.stringify(after),
        after: "{}",
      },
    }),
  ])

  // 文件删除失败不影响记录已删（原件可能本就不存在，如本地缺生产文件）。
  if (doc.filename) {
    const abs = resolveStoredDoc(doc.filename)
    if (abs) {
      try {
        await unlink(abs)
      } catch {
        /* 文件缺失 / 删不掉：记录已删即可 */
      }
    }
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE })
}
