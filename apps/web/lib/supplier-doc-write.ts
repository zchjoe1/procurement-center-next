/**
 * 供应商资质文件写入的公共规则（写开关 / 路径围栏 / 文件白名单 / 安全文件名）。
 *
 * 纯逻辑与目录约定集中在这里，让两个写接口（docs POST、docs/[docId] DELETE）
 * 用同一套判断，单测也能独立钉住。参照 standards/upload 的路径围栏写法。
 */
import path from "node:path"

/** 写开关：与供应商编辑一致，默认关。未设置 / 非 1/true/yes/on 即关。 */
export function docWritesEnabled(): boolean {
  return /^(1|true|yes|on)$/i.test(process.env.ALLOW_SUPPLIER_DOC_WRITES ?? "")
}

/** 原件目录：data/uploads/suppliers（与老项目 suppliers/ 子目录规范一致）。 */
export const DOC_ROOT = path.join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads", "suppliers")

/** 仅 PDF / 常见图片（最简版不做 Office/CSV 识别，也收紧攻击面）。 */
export const ALLOWED_DOC_EXT = new Set([".pdf", ".jpg", ".jpeg", ".png", ".gif", ".webp"])
export const MAX_DOC_BYTES = 20 * 1024 * 1024

/** 文件名清洗：去路径分隔符与非法字符、压空白、限长；空则回落 fallback。 */
export function safeDocName(raw: string, fallback: string, maxLen = 50): string {
  const r = String(raw ?? "")
    .trim()
    .replace(/[\\/:*?"<>|\r\n\t]/g, "_")
    .replace(/\s+/g, "")
    .replace(/^\.+/, "")
    .slice(0, maxLen)
  return r || fallback
}

/**
 * 供应商子目录 + 文件名 → 围栏后的绝对路径与相对存储路径。
 * 拒绝绝对路径 / 任何 .. 段 / 空字节 / 非法扩展名；resolve 后必须在 DOC_ROOT 内。
 * 返回 null 表示不合法（调用方返 400）。
 */
export function safeDocPath(
  supplierName: string,
  certName: string,
  ext: string
): { abs: string; rel: string } | null {
  const normalizedExt = ext.toLowerCase()
  if (!ALLOWED_DOC_EXT.has(normalizedExt)) return null
  const dirName = safeDocName(supplierName, "未命名", 60)
  const base = safeDocName(certName, "cert", 50)
  const relDir = `suppliers/${dirName}`
  // 目录部分再做一次 .. 防御（safeDocName 已去掉 / 和 \，这里双保险）。
  if (relDir.split("/").some((s) => s === ".." || s === "")) return null
  const abs = path.resolve(DOC_ROOT, dirName)
  if (!abs.startsWith(DOC_ROOT + path.sep)) return null
  return { abs, rel: `${relDir}/${base}${normalizedExt}` }
}

/**
 * 证件类型归一：只作为「同供应商同类型自动替换」的匹配键，不改 type 入库原文。
 * OCR 提示词要求 type 用简称，但模型偶发返回完整证书标题，这里做别名兜底。
 * 入库的 name 另由 normalizeCertName 收敛到规范名称。
 */
const CERT_TYPE_ALIASES: Record<string, string> = {
  iso9001: "ISO9001",
  iso14001: "ISO14001",
  iso45001: "ISO45001",
  "质量管理体系认证证书": "ISO9001",
  "质量管理体系": "ISO9001",
  "环境管理体系认证证书": "ISO14001",
  "环境管理体系": "ISO14001",
  "职业健康安全管理体系认证证书": "ISO45001",
  "职业健康安全管理体系": "ISO45001",
  "营业执照": "营业执照",
  "危化品经营许可证": "危化品经营许可证",
  "危险化学品经营许可证": "危化品经营许可证",
}

export function normalizeCertType(raw: string): string {
  const key = String(raw ?? "")
    .replace(/[\s\-_/（）()]/g, "")
    .toLowerCase()
  return CERT_TYPE_ALIASES[key] ?? key.toUpperCase()
}

/** 标准类型对应的规范证件名称：列表展示与归档文件名统一口径。 */
export const CERT_CANONICAL_NAMES: Record<string, string> = {
  ISO9001: "质量管理体系认证证书",
  ISO14001: "环境管理体系认证证书",
  ISO45001: "职业健康安全管理体系认证证书",
  营业执照: "营业执照",
  危化品经营许可证: "危化品经营许可证",
}

/** 从 type / name 中识别标准类型键；非标准类型返回 null。 */
function canonicalTypeOf(rawType: string, rawName: string): string | null {
  for (const raw of [rawType, rawName]) {
    const key = normalizeCertType(raw)
    if (key in CERT_CANONICAL_NAMES) return key
  }
  // OCR 偶发把完整标题写进 type/name（如 CERTIFICATE（ISO 9001:2015 质量管理体系认证证书））。
  const combined = `${rawType} ${rawName}`.toLowerCase()
  if (/iso\s*9001|9001|质量管理体系/.test(combined)) return "ISO9001"
  if (/iso\s*14001|14001|环境管理体系/.test(combined)) return "ISO14001"
  if (/iso\s*45001|45001|职业健康安全管理体系/.test(combined)) return "ISO45001"
  if (/营业执照/.test(combined)) return "营业执照"
  if (/危(险)?化学品?经营许可证/.test(combined)) return "危化品经营许可证"
  return null
}

/**
 * 证件名称归一：标准类型收敛到规范中文名，确保列表展示与归档文件名一致；
 * 其他类型保留原始 name（空则回退 type）。只用于 cert，survey 保留原件标题。
 */
export function normalizeCertName(rawType: string, rawName: string): string {
  const type = String(rawType ?? "").trim()
  const name = String(rawName ?? "").trim()
  const key = canonicalTypeOf(type, name)
  return key ? CERT_CANONICAL_NAMES[key] : name || type
}

/**
 * 校验一个已存的相对文件名是否落在 DOC_ROOT 内（DELETE 用，防越界删文件）。
 */
export function resolveStoredDoc(rel: string): string | null {
  const name = String(rel ?? "")
  if (!name || name.includes("\0") || path.isAbsolute(name)) return null
  if (name.split(/[\\/]+/).some((s) => s === "..")) return null
  const abs = path.resolve(DOC_ROOT, "..", name) // rel 形如 suppliers/xxx/yyy.ext
  if (!abs.startsWith(DOC_ROOT + path.sep)) return null
  return abs
}
