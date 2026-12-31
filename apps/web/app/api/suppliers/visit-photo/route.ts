import { readFile, realpath, stat } from "node:fs/promises"
import path from "node:path"

import { NextResponse } from "next/server"

import { requireSession } from "@/lib/require-session"

/**
 * 考察报告现场照片：仅允许读取 apps/web/data/uploads/suppliers/<供应商>/visits/<文件名>
 * 下的图片文件（对应 supplier_visit_photo.filename，形如「suppliers/XX公司/visits/xxx.jpeg」）。
 *
 * 多层围栏防跨目录越权读：
 * 1) 根目录收窄至 data/uploads/suppliers（不暴露 ledger/、standards/ 等其他模块附件）；
 * 2) 严格校验相对路径匹配 ^suppliers/[^/]+/visits/[^/]+$ 且扩展名在图片白名单内；
 * 3) 读取前通过 fs.realpath 二次校验真实路径仍在 data/uploads/suppliers/<供应商>/visits/ 内，
 *    防止符号链接越界读取其他目录或供应商资质原件。
 *
 * 文件不存在返回 404（不是 502）：详情页会先 stat，缺文件时直接画占位，
 * 不会发这个请求；这里兜底给收藏夹/手拼 URL 的情况。
 */

const ALLOWED = /\.(jpe?g|png|webp|gif)$/i
const VISIT_PHOTO_PATH_RE = /^suppliers\/([^/]+)\/visits\/([^/]+)$/
const REAL_VISIT_PHOTO_REL_RE = /^[^/]+\/visits\/[^/]+$/

const MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
}

function getSuppliersUploadRoot(): string {
  return path.join(
    /* turbopackIgnore: true */ process.cwd(),
    "data",
    "uploads",
    "suppliers"
  )
}

export async function GET(request: Request) {
  const denied = await requireSession(request)
  if (denied) return denied

  const name = new URL(request.url).searchParams.get("file") || ""
  if (
    !name ||
    name.includes("\0") ||
    name.includes("\\") ||
    name.includes("..")
  ) {
    return NextResponse.json({ error: "文件名不合法" }, { status: 400 })
  }

  const matched = VISIT_PHOTO_PATH_RE.exec(name)
  if (!matched) {
    return NextResponse.json({ error: "文件名不合法" }, { status: 400 })
  }
  const [, supplierDir, filename] = matched
  if (
    supplierDir === "." ||
    supplierDir === ".." ||
    filename === "." ||
    filename === ".." ||
    !ALLOWED.test(filename)
  ) {
    return NextResponse.json({ error: "文件名不合法" }, { status: 400 })
  }

  const root = path.resolve(getSuppliersUploadRoot())
  const file = path.resolve(
    /* turbopackIgnore: true */ root,
    supplierDir,
    "visits",
    filename
  )
  if (!file.startsWith(root + path.sep)) {
    return NextResponse.json({ error: "文件名不合法" }, { status: 400 })
  }

  let realRoot: string
  let realFile: string
  try {
    realRoot = await realpath(root)
    realFile = await realpath(file)
  } catch {
    return NextResponse.json({ error: "照片文件不存在" }, { status: 404 })
  }

  const realRel = path.relative(realRoot, realFile).split(path.sep).join("/")
  if (
    !realFile.startsWith(realRoot + path.sep) ||
    !REAL_VISIT_PHOTO_REL_RE.test(realRel) ||
    !ALLOWED.test(path.basename(realFile))
  ) {
    return NextResponse.json({ error: "文件名不合法" }, { status: 400 })
  }

  try {
    const info = await stat(realFile)
    if (!info.isFile()) {
      return NextResponse.json({ error: "照片文件不存在" }, { status: 404 })
    }
    const bytes = await readFile(realFile)
    const ext = (filename.split(".").pop() || "").toLowerCase()
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": MIME[ext] ?? "application/octet-stream",
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch {
    return NextResponse.json({ error: "照片文件不存在" }, { status: 404 })
  }
}
