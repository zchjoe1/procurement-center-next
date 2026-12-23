import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { mkdir, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

import { prisma } from "@/lib/db"
import { checkFileSignature } from "@/lib/file-signature"

/**
 * 台账附件归档（合同 / 发票原件）。
 *
 * 移植老项目 lib/ledger-attach.js 的落盘与命名规矩：
 *   · 按单据月份平铺归档：data/uploads/ledger/{contracts,invoices}/<YYYY>/<MM>/<文件名>
 *   · 文件命名「供应商_单据名」（合同）或「供应商_日期_金额元」（发票），取不到单据退回原名
 *   · 同单据同内容（sha256）幂等去重；只收常见文档格式、单文件 ≤30MB
 *   · 文件名与路径全部由服务端生成，不接受客户端路径（防目录穿越）
 *
 * 新栈的附件表 ledger_attachment 已在（25 条历史元数据，导入时没拷文件本体，
 * 读不到时由接口返回明确提示，不影响上传新文件）。
 */

export type LedgerAttachKind = "contract" | "invoice"

/** 附件根目录（rel_path 相对它存储，如 ledger/contracts/2026/10/xxx.pdf）。 */
export const LEDGER_ATTACH_ROOT = path.join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads")
export const LEDGER_ATTACH_MAX_BYTES = 30 * 1024 * 1024

export const LEDGER_ATTACH_EXTS = [
  ".pdf", ".ofd", ".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp",
  ".doc", ".docx", ".xls", ".xlsx", ".zip", ".rar", ".7z", ".txt",
]

const KIND_DIR: Record<LedgerAttachKind, string> = {
  contract: "contracts",
  invoice: "invoices",
}

const MIME_EXT: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/bmp": ".bmp",
  "application/zip": ".zip",
  "text/plain": ".txt",
  "application/msword": ".doc",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
}

/** 响应文件的 Content-Type（预览用）。 */
export const EXT_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".ofd": "application/octet-stream",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".zip": "application/zip",
  ".rar": "application/vnd.rar",
  ".7z": "application/x-7z-compressed",
  ".txt": "text/plain; charset=utf-8",
}

export function normAttachKind(value: unknown): LedgerAttachKind {
  return value === "invoice" ? "invoice" : "contract"
}

/** 文件名清洗：去非法字符（含路径分隔符）、空白折成下划线、去前导点、限长。 */
export function safeAttachName(raw: string | undefined, fallback: string, maxLen = 80): string {
  const r = String(raw ?? "")
    .trim()
    .replace(/[\\/:*?"<>|\r\n\t]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_{2,}/g, "_")
    .replace(/^[._]+/, "")
    .slice(0, maxLen)
  return r || fallback
}

/** 月份 → 归档目录的两段：'2026-10' ⇒ ['2026','10']；取不到 ⇒ ['unknown']。 */
export function attachMonthSegs(month: string): string[] {
  const m = String(month || "").match(/^(\d{4})-(\d{2})/)
  return m ? [m[1], m[2]] : ["unknown"]
}

function extFromMime(contentType: string | undefined): string {
  const mime = String(contentType || "").toLowerCase().split(";")[0].trim()
  return MIME_EXT[mime] || ""
}

type OrderInfo = { month: string; baseName: string }

/**
 * 查单据归属月份与自动命名基名；找不到或不是当前登录人工号经手的返回 null。
 * ⛔ 口径与台账列表同一套（合同看制单人 maker_*、发票看业务员 biz_*）：
 *    否则会出现「列表看不到这单、却凭单号就能上传/查看附件」的越权缺口。
 *    person 为空（未绑工号）一律 null —— 不能放空串去匹配经办人字段为空的行。
 */
export async function findOrderForAttach(
  kind: LedgerAttachKind,
  billcode: string,
  person: string
): Promise<OrderInfo | null> {
  const code = String(billcode || "").trim()
  const p = String(person || "").trim()
  if (!code || !p) return null
  if (kind === "invoice") {
    const row = await prisma.ledgerInvoice.findFirst({
      where: {
        billcode: code,
        OR: [
          { bizCode: p },
          { bizName: p },
          { bizPk: p },
        ],
      },
      select: { supplierName: true, billdate: true, amountCents: true, month: true },
    })
    if (!row) return null
    const date = String(row.billdate || "").slice(0, 10)
    const yuan = Math.round(Number(row.amountCents) / 100)
    const baseName = [row.supplierName, date, Number.isFinite(yuan) && yuan ? `${yuan}元` : ""]
      .filter(Boolean)
      .join("_")
    return { month: monthOfRow(row.month, row.billdate), baseName }
  }
  const row = await prisma.ledgerContract.findFirst({
    where: {
      billcode: code,
      OR: [
        { makerCode: p },
        { makerName: p },
        { makerPk: p },
      ],
    },
    select: { vendorName: true, name: true, makedate: true, month: true },
  })
  if (!row) return null
  const baseName = [row.vendorName, row.name].filter(Boolean).join("_")
  return { month: monthOfRow(row.month, row.makedate), baseName }
}

function monthOfRow(month: string | undefined, date: string | undefined): string {
  const m = String(month || "").match(/^\d{4}-\d{2}/)
  if (m) return m[0]
  const d = String(date || "").match(/^(\d{4})-(\d{2})/)
  return d ? `${d[1]}-${d[2]}` : ""
}

export type LedgerAttachmentRow = {
  id: number
  name: string
  ext: string
  size: number
  source: string
  mailId: number | null
  uploader: string
  createdAt: string
  url: string
  downloadUrl: string
}

/** 某单据下的附件列表（含可访问 URL）。 */
export async function listLedgerAttachments(
  kind: LedgerAttachKind,
  billcode: string
): Promise<LedgerAttachmentRow[]> {
  const rows = await prisma.ledgerAttachment.findMany({
    where: { kind, billcode: String(billcode || "") },
    orderBy: { id: "asc" },
  })
  return rows.map((r) => ({
    id: r.id,
    name: r.fileName || "",
    ext: r.ext || "",
    size: r.size || 0,
    source: r.source || "manual",
    mailId: r.mailId ?? null,
    uploader: r.uploaderName || "",
    createdAt: r.createdAt || "",
    url: `/api/ledger/attachments/file?id=${r.id}`,
    downloadUrl: `/api/ledger/attachments/file?id=${r.id}&download=1`,
  }))
}

export type SaveAttachmentInput = {
  kind: LedgerAttachKind
  billcode: string
  /** 当前登录人的 NC 工号：只能给本人经手的单据归档。 */
  person: string
  filename: string
  buf: Buffer
  contentType?: string
  source?: "manual" | "mail"
  mailId?: number | null
  userId?: number | null
  userName?: string
}

export type SaveAttachmentResult =
  | { ok: true; id: number; rel: string; month: string; dup?: boolean; message?: string }
  | { ok: false; message: string }

/** 保存一个附件（落盘 + 登记）；同单据同内容幂等返回已有记录。 */
export async function saveLedgerAttachment(
  input: SaveAttachmentInput
): Promise<SaveAttachmentResult> {
  const kind = normAttachKind(input.kind)
  const billcode = String(input.billcode || "").trim()
  const person = String(input.person || "").trim()
  if (!billcode) return { ok: false, message: "缺少单据号" }
  if (!person) return { ok: false, message: "尚未绑定 NC 工号" }
  const buf = input.buf
  if (!buf || !buf.length) return { ok: false, message: "文件为空" }
  if (buf.length > LEDGER_ATTACH_MAX_BYTES) {
    return { ok: false, message: "单个文件不能超过 30MB" }
  }

  const rawName = safeAttachName(input.filename, "原件", 80)
  let ext = (path.extname(rawName) || "").toLowerCase()
  if (!ext) ext = extFromMime(input.contentType)
  if (!LEDGER_ATTACH_EXTS.includes(ext)) {
    return {
      ok: false,
      message: `不支持的文件类型${ext ? `（${ext.replace(".", "")}）` : ""}，请上传 PDF / 图片 / Office 文档`,
    }
  }

  const sig = checkFileSignature(buf, ext)
  if (!sig.ok) return { ok: false, message: sig.message || "文件内容与扩展名不符" }

  const sha256 = createHash("sha256").update(buf).digest("hex")
  // ⛔ 先校验单据是不是自己经手的，再做幂等去重：否则凭单号+文件内容即可探出别人的附件 id。
  const order = await findOrderForAttach(kind, billcode, person)
  if (!order) return { ok: false, message: "找不到这条单据" }
  const dup = await prisma.ledgerAttachment.findFirst({
    where: { kind, billcode, sha256 },
    select: { id: true },
  })
  if (dup) {
    return { ok: true, dup: true, id: dup.id, rel: "", month: "", message: "该文件已在归档中，无需重复上传" }
  }

  const month = order.month || "unknown"

  const subDir = path.join("ledger", KIND_DIR[kind], ...attachMonthSegs(month))
  const absDir = path.join(LEDGER_ATTACH_ROOT, subDir)
  await mkdir(absDir, { recursive: true })

  const autoBase = order.baseName ? safeAttachName(order.baseName, "原件", 80) : ""
  const base = autoBase
    ? autoBase
    : rawName.toLowerCase().endsWith(ext)
      ? rawName.slice(0, -ext.length)
      : rawName
  let fname = `${base}${ext}`
  let n = 1
  while (existsSync(path.join(absDir, fname))) {
    n++
    fname = `${base}(${n})${ext}`
  }

  const abs = path.join(absDir, fname)
  await writeFile(abs, buf)

  const rel = `${subDir.split(path.sep).join("/")}/${fname}`
  try {
    const row = await prisma.ledgerAttachment.create({
      data: {
        kind,
        billcode,
        relPath: rel,
        fileName: fname,
        ext,
        size: buf.length,
        sha256,
        source: input.source === "mail" ? "mail" : "manual",
        mailId: input.mailId ?? null,
        uploaderId: input.userId ?? null,
        uploaderName: input.userName || "",
        createdAt: new Date().toISOString(),
      },
      select: { id: true },
    })
    return { ok: true, id: row.id, rel, month }
  } catch (error) {
    // 登记失败就把刚落的文件删掉，别留下孤儿文件。
    await unlink(abs).catch(() => {})
    throw error
  }
}

/** 删除附件（记录 + 文件）。普通用户只能删自己上传的，管理员可删任何来源；给了 person 还须单据属于该工号。 */
export async function removeLedgerAttachment(
  id: number,
  opts: { userId?: number | null; isAdmin?: boolean; person?: string }
): Promise<{ ok: boolean; id?: number; forbidden?: boolean; message?: string }> {
  const row = await prisma.ledgerAttachment.findUnique({ where: { id: Number(id) || 0 } })
  if (!row) return { ok: false, message: "附件不存在" }
  if (opts.person !== undefined) {
    const p = String(opts.person || "").trim()
    const order =
      p &&
      (await findOrderForAttach(
        normAttachKind(row.kind),
        row.billcode,
        p
      ))
    if (!order) {
      return { ok: false, forbidden: true, message: "无权操作不是本人经手的单据附件" }
    }
  }
  if (!opts.isAdmin) {
    if (row.source !== "manual" || Number(row.uploaderId) !== Number(opts.userId || 0)) {
      return { ok: false, forbidden: true, message: "只能删除自己上传的附件" }
    }
  }
  await prisma.ledgerAttachment.delete({ where: { id: row.id } })
  try {
    await unlink(resolveRelPath(row.relPath))
  } catch {
    // 文件已不在：只清记录。
  }
  return { ok: true, id: row.id }
}

/** rel_path → 绝对路径（带越界保护）。 */
export function resolveRelPath(rel: string): string {
  const parts = String(rel || "").split(/[\\/]+/)
  if (!rel || parts.some((s) => s === ".." || s === "")) {
    throw new Error("附件路径不合法")
  }
  const abs = path.resolve(LEDGER_ATTACH_ROOT, ...parts)
  if (!abs.startsWith(LEDGER_ATTACH_ROOT + path.sep)) {
    throw new Error("附件路径不合法")
  }
  return abs
}

export type ResolvedAttachment = {
  id: number
  abs: string
  fileName: string
  ext: string
  mime: string
  exists: boolean
}

/**
 * 按 id 找附件与磁盘路径；不存在或不属于该工号经手的单据返回 null。
 * ⛔ 必须先过单据归属（与列表同一套 person 口径），未绑工号（空串）一律 null。
 */
export async function resolveLedgerAttachment(
  id: number,
  person: string
): Promise<ResolvedAttachment | null> {
  const p = String(person || "").trim()
  if (!p) return null
  const row = await prisma.ledgerAttachment.findUnique({ where: { id: Number(id) || 0 } })
  if (!row) return null
  const order = await findOrderForAttach(
    normAttachKind(row.kind),
    row.billcode,
    p
  )
  if (!order) return null
  let abs = ""
  try {
    abs = resolveRelPath(row.relPath)
  } catch {
    return null
  }
  const ext = (row.ext || path.extname(row.fileName || "") || "").toLowerCase()
  return {
    id: row.id,
    abs,
    fileName: row.fileName || path.basename(abs),
    ext,
    mime: EXT_MIME[ext] || "application/octet-stream",
    exists: existsSync(/* turbopackIgnore: true */ abs),
  }
}
