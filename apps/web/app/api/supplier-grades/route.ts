import { NextRequest, NextResponse } from "next/server"

import { prisma } from "@/lib/db"
import { requireAdminUser } from "@/lib/require-admin"
import {
  importGradeRows,
  previewGradeImport,
  type GradeBinding,
} from "@/lib/supplier-grade-service"

/**
 * 年度合格定点供方评审表导入（管理员专属）。
 * POST multipart：file(.xls/.xlsx) + action=preview|import + bindings(JSON 可选)。
 * 预览不落库；确认导入按年度整体替换并写审计日志。
 */
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const NO_STORE = { "Cache-Control": "no-store" } as const
const MAX_BYTES = 20 * 1024 * 1024

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status, headers: NO_STORE })
}

export async function GET() {
  const rows = await prisma.supplierMaterialGrade.groupBy({
    by: ["year"],
    _count: { _all: true },
    orderBy: { year: "desc" },
  })
  return NextResponse.json(
    { ok: true, years: rows.map((r) => ({ year: r.year, rows: r._count._all })) },
    { headers: NO_STORE }
  )
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminUser(request)
  if (!auth.ok) return auth.response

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
  const action = String(form.get("action") ?? "preview")
  if (action !== "preview" && action !== "import") return fail("action 不合法")

  const upload = form.get("file")
  const isFile =
    upload !== null &&
    typeof upload === "object" &&
    "arrayBuffer" in upload &&
    "name" in upload &&
    typeof (upload as File).size === "number" &&
    (upload as File).size > 0
  if (!isFile) return fail("请上传评审表文件")
  const file = upload as File
  const ext = file.name.toLowerCase().slice(file.name.lastIndexOf("."))
  if (ext !== ".xls" && ext !== ".xlsx") return fail("仅支持 .xls / .xlsx 评审表")
  if (file.size > MAX_BYTES) return fail("文件超过 20 MB")

  let bindings: GradeBinding[] = []
  const rawBindings = form.get("bindings")
  if (typeof rawBindings === "string" && rawBindings.trim()) {
    try {
      const parsed = JSON.parse(rawBindings)
      if (!Array.isArray(parsed)) return fail("bindings 格式不合法")
      bindings = parsed
        .filter(
          (b): b is GradeBinding =>
            typeof b === "object" &&
            b !== null &&
            typeof b.supplierName === "string" &&
            typeof b.invoiceSupplier === "string"
        )
        .map((b) => ({
          supplierName: b.supplierName.trim(),
          invoiceSupplier: b.invoiceSupplier.trim(),
        }))
    } catch {
      return fail("bindings 格式不合法")
    }
  }

  try {
    const buf = Buffer.from(await file.arrayBuffer())
    if (action === "preview") {
      const summary = await previewGradeImport(buf, bindings)
      return NextResponse.json({ ok: true, ...summary }, { headers: NO_STORE })
    }
    const result = await importGradeRows(
      buf,
      { id: auth.user.id, name: auth.user.name || auth.user.username },
      bindings
    )
    return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE })
  } catch (error) {
    const message = error instanceof Error ? error.message : "解析失败"
    return fail(`评审表解析失败：${message}`)
  }
}
