import { readFile } from "node:fs/promises"

import { NextResponse, type NextRequest } from "next/server"

import { getSessionUser, tokenFromCookie } from "@/lib/auth"
import {
  findOrderForAttach,
  listLedgerAttachments,
  normAttachKind,
  removeLedgerAttachment,
  resolveLedgerAttachment,
  saveLedgerAttachment,
} from "@/lib/ledger-attach"
import { exportLedgerCsv, type ExportKind } from "@/lib/ledger-export"
import {
  ledgerContracts,
  ledgerInvoices,
  ledgerSummary,
  type ListQuery,
} from "@/lib/ledger-service"
import {
  isLedgerSyncRunning,
  ledgerSyncStatus,
  syncLedgerNow,
} from "@/lib/ledger-sync"
import { ledgerWritesEnabled } from "@/lib/ledger-write"

/**
 * 台账接口（合同 / 发票 / 附件 / 导出 / 同步）。
 *
 * 读：summary、contracts、invoices、attachments、attachments/file、export、sync-status。
 * 写（POST）：attachments（multipart 上传）、attachments/remove、sync。
 *   ⛔ 附件上传/删除受 ALLOW_LEDGER_WRITES 写开关控制，未设置即 503；
 *   手动同步沿用老系统口径：登录即可触发（普通用户也能刷新台账）。
 */

// 台账随 NC 同步变化，不能被构建期静态化或缓存。
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const LIST_KEYS: (keyof ListQuery)[] = [
  "page",
  "pageSize",
  "month",
  "status",
  "q",
  "sort",
  "dir",
]

const NO_STORE = { "Cache-Control": "no-store" } as const

function jsonOk(data: Record<string, unknown> = {}, init?: ResponseInit) {
  return NextResponse.json({ ok: true, ...data }, { ...init, headers: NO_STORE })
}

function jsonFail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status, headers: NO_STORE })
}

async function currentUser(request: NextRequest) {
  return getSessionUser(tokenFromCookie(request.headers.get("cookie")))
}

function localYmd(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params
  const search = new URL(request.url).searchParams

  try {
    // 台账按工号分权：所有人都须绑定 NC 工号；未绑 ⇒ 空集 + needBind（管理员不例外）。
    const user = await currentUser(request)
    if (!user) return jsonFail("未登录", 401)
    const person = String(user.ncPerson || "").trim()
    const needBind = !person

    // ---- 附件文件本体（预览 / 下载）----
    if (path[0] === "attachments" && path[1] === "file") {
      if (needBind) return jsonFail("尚未绑定 NC 工号", 403)
      const id = Number(search.get("id") || 0)
      // 附件归属校验在 resolve 里按单据与工号同口径判定，非本人经手返 null。
      const file = await resolveLedgerAttachment(id, person)
      if (!file) return jsonFail("附件不存在", 404)
      if (!file.exists) {
        return jsonFail("原件文件不在本机数据卷（迁移时未拷贝历史附件），可重新上传", 404)
      }
      const bytes = await readFile(file.abs)
      const disposition = search.get("download") === "1" ? "attachment" : "inline"
      return new NextResponse(bytes, {
        headers: {
          "Content-Type": file.mime,
          "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
          "Cache-Control": "private, no-store",
        },
      })
    }

    switch (path[0]) {
      case "summary": {
        // 注意：month 为空串时按「全期间」算，与列表的搜索态口径一致
        const month = search.get("month") || undefined
        const status = search.get("status") || undefined
        const summary = await ledgerSummary(month, person, status)
        return NextResponse.json(
          { ...summary, needBind },
          { headers: NO_STORE }
        )
      }
      case "contracts": {
        const list = await ledgerContracts(pickQuery(search), person)
        return NextResponse.json({ ...list, needBind }, { headers: NO_STORE })
      }
      case "invoices": {
        const list = await ledgerInvoices(pickQuery(search), person)
        return NextResponse.json({ ...list, needBind }, { headers: NO_STORE })
      }
      case "attachments": {
        const kind = normAttachKind(search.get("kind"))
        const billcode = (search.get("billcode") || "").trim()
        if (!billcode) return jsonFail("缺少单据号", 400)
        if (needBind) {
          return jsonOk({ kind, billcode, rows: [], needBind: true })
        }
        const order = await findOrderForAttach(kind, billcode, person)
        if (!order) return jsonFail("找不到这条单据", 404)
        return jsonOk({
          kind,
          billcode,
          needBind: false,
          rows: await listLedgerAttachments(kind, billcode),
        })
      }
      case "export": {
        if (needBind) return jsonFail("尚未绑定 NC 工号，无法导出台账", 403)
        const kind: ExportKind = search.get("kind") === "invoice" ? "invoice" : "contract"
        const csv = await exportLedgerCsv(kind, pickQuery(search), person)
        const ymd = localYmd()
        const en = (kind === "invoice" ? "invoices_" : "contracts_") + ymd + ".csv"
        const cn = (kind === "invoice" ? "发票台账_" : "合同台账_") + ymd + ".csv"
        return new NextResponse(csv, {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            // 中文文件名不能直接拼 header（latin1 限制）⇒ ASCII 兜底 + filename*。
            "Content-Disposition": `attachment; filename="${en}"; filename*=UTF-8''${encodeURIComponent(cn)}`,
            "Cache-Control": "no-store",
          },
        })
      }
      case "sync-status":
        return jsonOk({ ...(await ledgerSyncStatus()) })
      default:
        return jsonFail("未知的台账接口", 404)
    }
  } catch (error) {
    console.error("台账查询失败", error)
    return jsonFail("台账查询失败，请稍后重试", 502)
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params

  try {
    const user = await currentUser(request)
    if (!user) return jsonFail("未登录", 401)
    const person = String(user.ncPerson || "").trim()

    // ---- 手动触发台账同步（登录即可，老系统同口径）----
    if (path[0] === "sync") {
      if (isLedgerSyncRunning()) {
        return jsonOk({ running: true, sync: await ledgerSyncStatus() })
      }
      void syncLedgerNow()
      return jsonOk({ started: true, sync: await ledgerSyncStatus() })
    }

    // ---- 附件：上传 / 删除（受写开关控制）----
    if (path[0] === "attachments") {
      if (!ledgerWritesEnabled()) {
        return jsonFail("台账写操作尚未开启（需设置 ALLOW_LEDGER_WRITES=1）", 503)
      }
      // 未绑工号看不到台账，自然也不应能传/删附件。
      if (!person) return jsonFail("尚未绑定 NC 工号", 403)

      if (path[1] === "remove") {
        const body = (await request.json().catch(() => ({}))) as { id?: number | string }
        const result = await removeLedgerAttachment(Number(body.id), {
          userId: user.id,
          isAdmin: user.role === "admin",
          person,
        })
        if (!result.ok) {
          return jsonFail(result.message || "删除失败", result.forbidden ? 403 : 404)
        }
        return jsonOk({ id: result.id })
      }

      const contentType = request.headers.get("content-type") ?? ""
      if (!contentType.toLowerCase().includes("multipart/form-data")) {
        return jsonFail("请以表单方式上传文件", 400)
      }
      let form: FormData
      try {
        form = await request.formData()
      } catch {
        return jsonFail("无法解析上传表单", 400)
      }
      const kind = normAttachKind(form.get("kind"))
      const billcode = String(form.get("billcode") ?? "").trim()
      if (!billcode) return jsonFail("缺少单据号", 400)

      // ⛔ 不用 instanceof File（Node 的 undici File 与全局 File 不同实例），鸭子类型识别。
      const upload = form.get("file")
      const isFile =
        upload !== null &&
        typeof upload === "object" &&
        "arrayBuffer" in upload &&
        "name" in upload &&
        typeof (upload as File).size === "number"
      if (!isFile) return jsonFail("未收到文件", 400)
      const file = upload as File
      if (file.size <= 0) return jsonFail("文件为空", 400)
      if (file.size > 30 * 1024 * 1024) return jsonFail("单个文件不能超过 30MB", 413)

      const order = await findOrderForAttach(kind, billcode, person)
      if (!order) return jsonFail("找不到这条单据", 404)

      const buf = Buffer.from(await file.arrayBuffer())
      const result = await saveLedgerAttachment({
        kind,
        billcode,
        person,
        filename: file.name || "原件",
        buf,
        contentType: file.type,
        source: "manual",
        userId: user.id,
        userName: user.name || user.username,
      })
      if (!result.ok) return jsonFail(result.message, 400)
      return jsonOk({
        id: result.id,
        dup: Boolean(result.dup),
        message: result.message || "",
        rows: await listLedgerAttachments(kind, billcode),
      })
    }

    return jsonFail("未知的台账接口", 404)
  } catch (error) {
    console.error("台账写操作失败", error)
    return jsonFail("台账操作失败，请稍后重试", 502)
  }
}

/** 只取白名单参数，多余 query 不进查询条件。 */
function pickQuery(search: URLSearchParams): ListQuery {
  const query: ListQuery = {}
  for (const key of LIST_KEYS) {
    const value = search.get(key)
    if (value !== null) query[key] = value
  }
  return query
}
