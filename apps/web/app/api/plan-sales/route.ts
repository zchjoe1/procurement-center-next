import { NextRequest, NextResponse } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import { requireAdmin } from "@/lib/require-admin"
import {
  buildRebuildPlanData,
  getLastPlanRefreshError,
  invalidatePlanCache,
} from "@/features/reports-plan/rebuild-plan-data"
import {
  parseSalesPlanXlsx,
  SalesPlanParseError,
} from "@/features/reports-plan/sales-plan-2027"
import { saveSalesPlan } from "@/features/reports-plan/sales-plan-storage"

/**
 * 销售计划上传：POST multipart（file + mode=preview|save）。
 *
 * - 仅管理员（未登录 401、非 admin 403）；
 * - preview：只解析校验，不写盘；返回解析预览（7 组目标 + 未映射大类）；
 * - save：重新解析后写 data/uploads/plan-sales/ 原件与 SQLite sales_plan_snapshots 解析结果，
 *   清空计划缓存并等待一次强制重算（新快照写库后返回），确保前端刷新立刻看到新销量；
 *   若强制重算失败，销售计划仍已保存，返回 200 + warning（页面回退旧缓存/快照）；
 * - 仅支持 .xlsx，≤10MB。
 */
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const NO_STORE = { "Cache-Control": "no-store" } as const
export const MAX_SALES_XLSX_BYTES = 10 * 1024 * 1024

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status, headers: NO_STORE })
}

function field(form: FormData, key: string): string {
  const value = form.get(key)
  return typeof value === "string" ? value.trim() : ""
}

export async function POST(request: NextRequest) {
  const denied = await requireAdmin(request)
  if (denied) return denied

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

  const mode = field(form, "mode")
  if (mode !== "preview" && mode !== "save") {
    return fail("mode 只能是 preview 或 save")
  }

  const upload = form.get("file")
  const isFile =
    upload !== null &&
    typeof upload === "object" &&
    "arrayBuffer" in upload &&
    "name" in upload &&
    typeof (upload as File).size === "number"
  if (!isFile) return fail("请选择要上传的 .xlsx 销售计划文件")
  const file = upload as File
  if (!file.size) return fail("上传文件为空，请重新选择")
  if (file.size > MAX_SALES_XLSX_BYTES) return fail("文件超过 10 MB，请压缩或拆分后再上传")
  const originalName = file.name || "销售计划.xlsx"
  const lower = originalName.toLowerCase()
  if (lower.endsWith(".xls")) {
    return fail("仅支持 .xlsx 文件，请将 .xls 另存为 .xlsx 后再上传")
  }
  if (!lower.endsWith(".xlsx")) {
    return fail("仅支持 .xlsx 文件")
  }

  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await file.arrayBuffer())
  } catch {
    return fail("读取上传文件失败，请重试")
  }

  const actor = await getSessionUser(tokenFromCookie(request.headers.get("cookie")))
  if (!actor) return fail("未登录", 401)

  try {
    if (mode === "preview") {
      const preview = parseSalesPlanXlsx(bytes, {
        originalName,
        size: file.size,
      })
      return NextResponse.json({ ok: true, preview }, { headers: NO_STORE })
    }

    // save：saveSalesPlan 内部会重新解析后写原件与解析结果入库
    const { saved, preview } = await saveSalesPlan({
      bytes,
      originalName,
      uploadedBy: actor.name || actor.username,
    })
    invalidatePlanCache()
    // 强制重算要等 NC 桥（冷取约 11–20 秒）：用流式响应先把响应头发出去，
    // 避免反向代理/浏览器代理的响应头 10 秒超时；JSON 体仍等重算完成才写出，
    // 客户端 res.json() 拿到结果时新销量与新快照都已生效。
    const encoder = new TextEncoder()
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        // 先写一个空格让响应头立即发出（JSON 允许前导空白）；重算完成后才写正文
        controller.enqueue(encoder.encode(" "))
        void (async () => {
          let warning: string | undefined
          try {
            await buildRebuildPlanData(true)
            if (getLastPlanRefreshError()) {
              warning = "销售计划已保存，但计划重算失败，页面暂时显示上次结果"
            }
          } catch (refreshError) {
            console.warn("[plan-sales] 销售计划已保存，但强制重算失败：", refreshError)
            warning = "销售计划已保存，但计划重算失败，页面暂时显示上次结果"
          }
          controller.enqueue(
            encoder.encode(
              JSON.stringify({ ok: true, saved, preview, ...(warning ? { warning } : {}) })
            )
          )
          controller.close()
        })()
      },
    })
    return new NextResponse(stream, {
      status: 200,
      headers: { ...NO_STORE, "Content-Type": "application/json; charset=utf-8" },
    })
  } catch (error) {
    if (error instanceof SalesPlanParseError) {
      return fail(error.message)
    }
    console.error("[plan-sales] 保存/解析销售计划失败", error)
    return fail("保存销售计划失败，请稍后重试", 500)
  }
}
