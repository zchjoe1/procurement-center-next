/**
 * 供应商资质 OCR 字段提取（自老栈 lib/cert-file.js 移植，只读参考 /tmp/old-pcn）。
 *
 * 只做「prompt + 模型返回原文 → 结构化字段」这一段纯逻辑，不碰 HTTP / 数据库，
 * 便于单测用 mock 返回钉住。视觉/文本调用走 lib/llm.ts 的现成通道
 * （callVisionLLM / callTextLLM），模型/key 由系统设置或 LLM_API_KEY 提供。
 *
 * ⛔ 最简版（用户 2026-12-09 选 1）：不装 sharp / @napi-rs/canvas。
 *    图片直接送视觉模型（歪照片方向纠正不做）、PDF 只走文字层（扫描件不渲染）。
 */

/** 老项目 cert-file.js 的 CERT_PROMPT 原文（字段口径一致，不改）。 */
export const CERT_PROMPT =
  "请从这份供应商资料文件中提取结构化信息，先判断它属于哪一类：" +
  "（a）证照类：营业执照、ISO 体系认证、各类经营/生产许可证、资质证书等，有有效期概念；" +
  "（b）过程资料类：供方质保能力调查评价表、考察报告、自查报告、防造假承诺书、质量声明等供方出具的声明/自查/评价类文件，它们没有有效期概念。" +
  "严格只输出一个 JSON 数组，不要任何解释文字、不要 markdown 代码块。格式：" +
  '[{"supplier":"文件所属单位全称","type":"资料类型","name":"文件标题","issued":"YYYY-MM-DD","expiry":"YYYY-MM-DD","note":"备注或要点摘要"}]。' +
  "要求：supplier 取文件上的获证/受评/出具单位全称：证照取持证企业，表格取「供方名称」栏或盖章单位，自查报告/承诺书/声明取落款盖章单位；" +
  "注意表格抬头的印制单位（表主/采购方）与收件方/致函对象（如「XX 公司：」）**不是**供方，不要当作 supplier；没有就留空字符串；" +
  "证照类：issued/expiry 归一化为 YYYY-MM-DD，type 一律用**简称**（ISO9001/营业执照/安全生产许可证等），完整证书标题写在 name；" +
  "过程资料类：type 用文件真实类别简称（如「供方质保能力调查评价表」「考察报告」「自查报告」），name 填文件标题，issued/expiry/note 一律留空字符串；绝不编造内容。";

/**
 * 过程资料识别规则（OCR 归一与上传写库共用，避免两处口径分叉）。
 * 供方出具的风险识别/应对、自查、声明/承诺等没有有效期概念，不归为资质证件。
 */
const SURVEY_RE =
  /调查表|调查评价|质保能力|供方评价|供应商评价|评审表|考察报告|现场审核|质量协议|自查|防造假|承诺书|质量声明|风险识别|风险分析|应对措施表|风险应对|供方风险/;

export function classifyDocKind(type: string, name: string, note = ""): "cert" | "survey" {
  return SURVEY_RE.test(`${type} ${name} ${note}`) ? "survey" : "cert"
}

export type OcrField = {
  supplier: string
  type: string
  name: string
  issuedDate: string
  expiryDate: string
  note: string
  docKind: "cert" | "survey"
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim()
}

/** 日期归一化为 YYYY-MM-DD（容忍 / 与中文年月日），无法识别留空。 */
function normDate(value: unknown): string {
  const s = asText(value).replace(/[年月.\/]/g, "-").replace(/日/g, "")
  const m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (!m) return ""
  const [, y, mo, d] = m
  return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`
}

/**
 * 解析模型返回原文为字段数组。容忍 markdown 代码块、前后废话、单对象（同老项目 parseCertJSON）。
 * 返回 null 表示解析不出任何记录。
 */
export function parseCertJSON(answer: string): Record<string, string>[] | null {
  const t = String(answer || "")
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim()
  const arr = t.match(/\[[\s\S]*\]/)
  if (arr) {
    try {
      const o = JSON.parse(arr[0])
      if (Array.isArray(o)) return o.filter((x) => x && typeof x === "object")
    } catch {
      /* 数组解析失败继续试单对象 */
    }
  }
  const one = t.match(/\{[\s\S]*\}/)
  if (one) {
    try {
      const o = JSON.parse(one[0])
      if (o && typeof o === "object") return [o as Record<string, string>]
    } catch {
      /* 均失败返回 null */
    }
  }
  return null
}

/** 把模型原始行归一化成 OCR 字段（只取第一条、同老项目「一份文件只认一家供方」）。 */
export function normalizeOcrFields(rows: Record<string, string>[] | null): OcrField[] {
  if (!rows || !rows.length) return []
  const r = rows[0]
  const supplier = asText(r.supplier ?? r.supplier_name)
  const type = asText(r.type)
  const name = asText(r.name)
  const note = asText(r.note)
  const docKind: OcrField["docKind"] = classifyDocKind(type, name, note)
  return [
    {
      supplier,
      type,
      name,
      issuedDate: docKind === "survey" ? "" : normDate(r.issued),
      expiryDate: docKind === "survey" ? "" : normDate(r.expiry),
      note: docKind === "survey" ? "" : note,
      docKind,
    },
  ]
}

/** 一步到位：模型原文 → 归一化字段（OCR 接口与单测共用）。 */
export function fieldsFromAnswer(answer: string): OcrField[] {
  return normalizeOcrFields(parseCertJSON(answer))
}
