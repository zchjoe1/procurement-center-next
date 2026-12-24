import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { requireAdmin } from "@/lib/require-admin"
import { uploadStandard } from "@/lib/standards-upload-service"

/**
 * 标准上传（管理员专属）· HTTP 包装层。
 *
 * 业务体已拆到 lib/standards-upload-service.ts（2026-12-21）：物料名必填 → 品类兜底 →
 * 原件 sha256 去重落盘 → 标准号冲突分档（未确认不入库）→ 版本替换确认 →
 * 同名物料补充合并 → 新增。
 * ⛔ 只支持 PDF / DOCX / 图片，其他类型一律 400，不写半成品记录。
 */
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function POST(request: NextRequest) {
  try {
    // 上传只给管理员：未登录 401、非 admin 403，统一走 requireAdmin。
    const denied = await requireAdmin(request)
    if (denied) return denied

    const contentType = request.headers.get("content-type") ?? ""
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      return NextResponse.json(
        { ok: false, error: "请以表单方式提交（multipart/form-data）" },
        { status: 400 }
      )
    }

    let form: FormData
    try {
      form = await request.formData()
    } catch {
      return NextResponse.json({ ok: false, error: "无法解析上传表单" }, { status: 400 })
    }

    const actor = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
    const { status, body } = await uploadStandard(
      form,
      actor ? { id: actor.id, name: actor.name || actor.username } : undefined
    )
    return NextResponse.json(body, { status })
  } catch (error) {
    console.error("标准上传失败", error)
    return NextResponse.json(
      { ok: false, error: "上传失败，请稍后重试" },
      { status: 500 }
    )
  }
}
