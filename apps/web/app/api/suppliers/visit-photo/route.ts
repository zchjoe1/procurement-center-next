import { readFile } from "node:fs/promises"
import path from "node:path"

import { NextResponse } from "next/server"

import { requireSession } from "@/lib/require-session"

/**
 * 考察报告现场照片：读本地数据卷 apps/web/data/uploads/ 下的
 * supplier_visit_photo.filename（形如「suppliers/XX公司/visits/xxx.jpeg」）。
 *
 * 与标准原件同一套护栏：扩展名白名单 + 逐段拼接 + resolve 后必须仍在上传根目录内，
 * 否则任何登录用户都能用一个 filename 读任意文件。
 *
 * 文件不存在返回 404（不是 502）：详情页会先 stat，缺文件时直接画占位，
 * 不会发这个请求；这里兜底给收藏夹/手拼 URL 的情况。
 */

const ROOT = path.join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads")
const ALLOWED = /\.(jpe?g|png|webp|gif)$/i

const MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
}

export async function GET(request: Request) {
  const denied = await requireSession(request)
  if (denied) return denied
  const name = new URL(request.url).searchParams.get("file") || ""
  if (!name || !ALLOWED.test(name) || name.includes("..")) {
    return NextResponse.json({ error: "文件名不合法" }, { status: 400 })
  }

  const root = path.resolve(ROOT)
  const segments = name.split("/").filter(Boolean)
  const file = path.resolve(/* turbopackIgnore: true */ root, ...segments)
  if (!file.startsWith(root + path.sep)) {
    return NextResponse.json({ error: "文件名不合法" }, { status: 400 })
  }

  try {
    const bytes = await readFile(file)
    const ext = (name.split(".").pop() || "").toLowerCase()
    const base = segments[segments.length - 1] || "photo.jpg"
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": MIME[ext] ?? "application/octet-stream",
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(base)}`,
        "Cache-Control": "private, max-age=300",
      },
    })
  } catch {
    return NextResponse.json({ error: "照片文件不存在" }, { status: 404 })
  }
}
