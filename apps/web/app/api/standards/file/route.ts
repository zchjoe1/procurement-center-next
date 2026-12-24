import { readFile } from "node:fs/promises"
import path from "node:path"

import { NextResponse } from "next/server"

import { requireSession } from "@/lib/require-session"

/**
 * 标准原件：读本地数据卷 apps/web/data/uploads/standards/（2026-11-30 迁自老系统）。
 *
 * 迁移说明：原先服务端登录老采购中心、带 cookie 取二进制再转发；
 * 现在 9 个原件（PDF + JPG 扫描件）已拷进新项目数据卷，直接读本地文件。
 *
 * ⚠️ 老系统目录里大半是 .jpg 扫描件，原实现只放行 .pdf —— 那批扫描件
 *    在老系统里也点不开。这里一并放开 jpg/jpeg/png。
 * 文件名来自 standard_doc.filename（形如「焊条/xxx.pdf」），只允许指向 uploads/standards/ 下。
 */

const ROOT = path.join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads", "standards")
const ALLOWED = /\.(pdf|docx|jpe?g|png|gif)$/i

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
}

export async function GET(request: Request) {
  const denied = await requireSession(request)
  if (denied) return denied
  const name = new URL(request.url).searchParams.get("name") || ""
  if (!name || !ALLOWED.test(name) || name.includes("..")) {
    return NextResponse.json({ error: "文件名不合法" }, { status: 400 })
  }

  try {
    // 逐段拼，防绝对路径与 .. 穿越；扩展名白名单已在上面挡住。
    const segments = name.split("/").filter(Boolean)
    const file = path.join(/* turbopackIgnore: true */ ROOT, ...segments)
    if (!file.startsWith(ROOT + path.sep)) {
      return NextResponse.json({ error: "文件名不合法" }, { status: 400 })
    }

    const bytes = await readFile(file)
    const ext = (name.split(".").pop() || "pdf").toLowerCase()
    const base = name.split("/").pop() || "standard.pdf"
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": MIME[ext] ?? "application/octet-stream",
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(base)}`,
        "Cache-Control": "private, max-age=300",
      },
    })
  } catch (error) {
    console.error("标准原件读取失败", error)
    return NextResponse.json({ error: "原件暂不可用" }, { status: 502 })
  }
}
