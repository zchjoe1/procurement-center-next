import { readFile } from "node:fs/promises"

import { NextRequest, NextResponse } from "next/server"

import { prisma } from "@/lib/db"
import { requireSession } from "@/lib/require-session"
import { ALLOWED_DOC_EXT, resolveStoredDoc } from "@/lib/supplier-doc-write"

/**
 * 供应商资质证件原件：读 data/uploads/suppliers 下 supplier_doc.filename 指向的文件。
 *
 * - 只认属于该供应商的证件记录，防猜 docId 串读；
 * - 路径走 resolveStoredDoc 围栏（绝对路径 / .. 越界一律 400）；
 * - 扩展名白名单沿用 ALLOWED_DOC_EXT；
 * - 默认 inline 预览，`?download=1` 改为 attachment 下载。
 * 文件不存在返回 404（老系统迁移来的记录可能没有原件）。
 */

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
}

const NO_STORE = { "Cache-Control": "no-store" } as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; docId: string }> }
) {
  const denied = await requireSession(request)
  if (denied) return denied

  const { id, docId } = await params
  const supplierId = Number(id)
  const docKey = Number(docId)
  if (!Number.isInteger(supplierId) || supplierId <= 0 || !Number.isInteger(docKey) || docKey <= 0) {
    return NextResponse.json({ ok: false, error: "参数不合法" }, { status: 400, headers: NO_STORE })
  }

  const doc = await prisma.supplierDoc.findUnique({
    where: { id: docKey },
    select: { id: true, supplierId: true, filename: true, name: true, type: true },
  })
  if (!doc || doc.supplierId !== supplierId) {
    return NextResponse.json({ ok: false, error: "证件不存在" }, { status: 404, headers: NO_STORE })
  }

  const filename = (doc.filename ?? "").trim()
  if (!filename) {
    return NextResponse.json({ ok: false, error: "该证件没有原件文件" }, { status: 404, headers: NO_STORE })
  }
  const ext = filename.slice(filename.lastIndexOf(".")).toLowerCase()
  if (!ALLOWED_DOC_EXT.has(ext)) {
    return NextResponse.json({ ok: false, error: "文件类型不支持" }, { status: 400, headers: NO_STORE })
  }

  const abs = resolveStoredDoc(filename)
  if (!abs) {
    return NextResponse.json({ ok: false, error: "文件路径不合法" }, { status: 400, headers: NO_STORE })
  }

  let bytes: Buffer
  try {
    bytes = await readFile(abs)
  } catch {
    return NextResponse.json({ ok: false, error: "原件文件不存在" }, { status: 404, headers: NO_STORE })
  }

  const download = new URL(request.url).searchParams.get("download") === "1"
  const base = (doc.name || doc.type || "证件").replace(/[\\/:*?"<>|\r\n]/g, "_")
  const encoded = encodeURIComponent(`${base}${ext}`)
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": MIME[ext] ?? "application/octet-stream",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encoded}`,
      "Cache-Control": "private, max-age=300",
    },
  })
}
