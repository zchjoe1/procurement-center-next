/**
 * 邮件发票解析层（纯函数，不碰网络 ⇒ 可单测）。
 *
 * 从老系统 lib/mailparse.js 平移，规则原样保留：
 * - 发件人域名只认 ASCII（IMAP SEARCH 传中文会报错 ⇒ 服务端只搜域名，中文本地过滤）
 * - 主题里是数电票通知（【销售方】开具的数电票【发票号码:…】），正文是
 *   quoted-printable 编码的 HTML，含 发票号码 / 开票日期 / 价税合计 / 销售方 / 购买方
 * - 抽不到就给空串，绝不猜
 */

export interface MailProvider {
  name: string
  host: string
  port: number
  tls: boolean
  auth: "app-password" | "oauth2"
  hint: string
}

/** 常用邮箱预设（网页端授权码 / 专用密码；OAuth2 暂不支持）。 */
export const MAIL_PROVIDERS: Record<string, MailProvider> = {
  qq: {
    name: "QQ 邮箱",
    host: "imap.qq.com",
    port: 993,
    tls: true,
    auth: "app-password",
    hint: "QQ 邮箱网页版 → 设置 → 账号 → 开启 IMAP/SMTP 服务 → 生成授权码（16 位）",
  },
  "163": {
    name: "网易 163 邮箱",
    host: "imap.163.com",
    port: 993,
    tls: true,
    auth: "app-password",
    hint: "网页版 设置 → POP3/SMTP/IMAP → 开启 IMAP 并获取授权码",
  },
  "126": {
    name: "网易 126 邮箱",
    host: "imap.126.com",
    port: 993,
    tls: true,
    auth: "app-password",
    hint: "同 163：开启 IMAP 后获取授权码",
  },
  "tencent-exmail": {
    name: "腾讯企业邮",
    host: "imap.exmail.qq.com",
    port: 993,
    tls: true,
    auth: "app-password",
    hint: "需管理员开启 IMAP；凭据为「客户端专用密码」（非登录密码）",
  },
  "aliyun-exmail": {
    name: "阿里云企业邮",
    host: "imap.qiye.aliyun.com",
    port: 993,
    tls: true,
    auth: "app-password",
    hint: "网页版开启 IMAP 后获取客户端专用密码",
  },
  "netease-exmail": {
    name: "网易企业邮",
    host: "imap.qiye.163.com",
    port: 993,
    tls: true,
    auth: "app-password",
    hint: "同网易个人邮：开启 IMAP 后获取授权码",
  },
  icloud: {
    name: "iCloud 邮箱",
    host: "imap.mail.me.com",
    port: 993,
    tls: true,
    auth: "app-password",
    hint: "需在 Apple ID 里生成「App 专用密码」",
  },
  outlook: {
    name: "Outlook / Microsoft 365",
    host: "outlook.office365.com",
    port: 993,
    tls: true,
    auth: "oauth2",
    hint: "微软已停用基础认证：暂不支持直连，可设置自动转发到已绑定邮箱",
  },
  gmail: {
    name: "Gmail",
    host: "imap.gmail.com",
    port: 993,
    tls: true,
    auth: "oauth2",
    hint: "需 OAuth2，暂不支持；可用自动转发到已绑定邮箱",
  },
  "imap-custom": {
    name: "其他（手填 IMAP）",
    host: "",
    port: 993,
    tls: true,
    auth: "app-password",
    hint: "手填 IMAP 主机与端口；凭据用该邮箱的授权码或客户端专用密码",
  },
}

export function providerOf(id: string | undefined | null): MailProvider {
  return MAIL_PROVIDERS[String(id ?? "")] ?? MAIL_PROVIDERS["imap-custom"]
}

/** 对外给界面的预设清单（不含内部实现字段之外的东西）。 */
export function providerOptions(): {
  id: string
  name: string
  host: string
  port: number
  auth: MailProvider["auth"]
  hint: string
}[] {
  return Object.entries(MAIL_PROVIDERS).map(([id, p]) => ({
    id,
    name: p.name,
    host: p.host,
    port: p.port,
    auth: p.auth,
    hint: p.hint,
  }))
}

/** RFC2047 解码：=?charset?B|Q?…?=（多段拼接；折行先拼回）。 */
export function decodeMimeHeader(input: unknown): string {
  let s = String(input ?? "")
  s = s.replace(/\?=[ \t]*\r?\n[ \t]*=\?/g, "?==?")
  s = s.replace(/\r?\n[ \t]+/g, " ")
  return s.replace(
    /=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g,
    (all, charset: string, enc: string, payload: string) => {
      try {
        const cs = charset.toLowerCase()
        const buf =
          enc === "B" || enc === "b"
            ? Buffer.from(payload, "base64")
            : Buffer.from(
                payload
                  .replace(/_/g, " ")
                  .replace(/=([0-9A-Fa-f]{2})/g, (_m, h: string) =>
                    String.fromCharCode(parseInt(h, 16))
                  ),
                "binary"
              )
        if (cs === "gb2312" || cs === "gbk" || cs === "gb18030") {
          return decodeGbk(buf)
        }
        const map: Record<string, BufferEncoding> = {
          "utf-8": "utf8",
          utf8: "utf8",
          "iso-8859-1": "latin1",
          "us-ascii": "utf8",
        }
        return buf.toString(map[cs] ?? "utf8")
      } catch {
        return all
      }
    }
  )
}

/**
 * Node 不带 GBK 解码器（TextDecoder 在完整 ICU 构建里才有）。
 * 邮件主题里 GBK 的 RFC2047 编码很常见：用 TextDecoder 探测，不可用则退回 latin1。
 */
function decodeGbk(buf: Buffer): string {
  try {
    return new TextDecoder("gbk").decode(buf)
  } catch {
    return buf.toString("utf8")
  }
}

/** quoted-printable 解码：=XX + 软换行；已是 Unicode 的正文不再二次回转。 */
export function qpDecode(input: unknown): string {
  let s = String(input ?? "")
  const alreadyUnicode = /[^\x00-\xff]/.test(s)
  s = s.replace(/=\r?\n/g, "")
  s = s.replace(/=([0-9A-Fa-f]{2})/g, (_m, h: string) =>
    String.fromCharCode(parseInt(h, 16))
  )
  if (alreadyUnicode) return s
  return Buffer.from(s, "binary").toString("utf8")
}

/** HTML → 纯文本（去标签 + 解常见实体）。 */
export function stripHtml(input: unknown): string {
  let s = String(input ?? "")
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
  s = s.replace(/<br\s*\/?>/gi, " ")
  s = s.replace(/<\/?(p|div|tr|table|li|h\d)[^>]*>/gi, " ")
  s = s.replace(/<[^>]+>/g, " ")
  const ent: Record<string, string> = {
    nbsp: " ",
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    "#39": "'",
    "#160": " ",
  }
  s = s.replace(/&(#?[0-9a-zA-Z]+);/g, (m, e: string) => {
    if (ent[e] != null) return ent[e]
    if (/^#\d+$/.test(e)) return String.fromCharCode(parseInt(e.slice(1), 10))
    if (/^#x[0-9a-f]+$/i.test(e)) return String.fromCharCode(parseInt(e.slice(2), 16))
    return m
  })
  return s.replace(/\s+/g, " ").trim()
}

const NUM = "([0-9]{15,25})"
const REG = {
  invoiceNo: [
    new RegExp("发票号码[:：]?\\s*" + NUM),
    new RegExp("数电票号码[:：]?\\s*" + NUM),
  ],
  date: [
    /开票日期[:：]?\s*([0-9]{4})[-/年]([0-9]{1,2})[-/月]([0-9]{1,2})/,
    /(?:开票)?日期[:：]?\s*([0-9]{4})[-/年]([0-9]{1,2})[-/月]([0-9]{1,2})/,
  ],
  amount: [
    /(?:价税合计|价税总计|价税金额)[^0-9]{0,12}([0-9][0-9,]*\.?[0-9]{0,2})/,
    /(?:^|[^金])合计[:：]?\s*([0-9][0-9,]*\.?[0-9]{0,2})/,
  ],
  netAmount: [/(?:^|[^税])金额[:：]?\s*([0-9][0-9,]*\.?[0-9]{0,2})/],
  taxAmount: [/税额[:：]?\s*([0-9][0-9,]*\.?[0-9]{0,2})/],
  seller: [
    /(?:销售方|销方|开票方)[^名称]{0,8}名称[:：]?\s*([^\s，,。;；|]{4,40})/,
    /(?:销售方|销方|开票方)[:：]?\s*([^\s，,。;；|]{4,40})/,
  ],
  buyer: [
    /(?:购买方|购方|购货方)[^名称]{0,8}名称[:：]?\s*([^\s，,。;；|]{4,40})/,
    /(?:购买方|购方|购货方)[:：]?\s*([^\s，,。;；|]{4,40})/,
  ],
}

export interface ExtractedInvoiceFields {
  subject: string
  invoiceNo: string
  date: string
  amount: number
  netAmount: number
  taxAmount: number
  seller: string
  buyer: string
  companies: string[]
}

const pad = (n: string) => n.padStart(2, "0")

/** 从邮件（主题 + 正文）抽发票要素；抽不到就给空串，绝不猜。 */
export function extractInvoiceFields(input: {
  subject?: unknown
  text?: unknown
  html?: unknown
}): ExtractedInvoiceFields {
  const subject = decodeMimeHeader(input.subject ?? "")
  const rawBody = input.text != null ? String(input.text) : String(input.html ?? "")
  const body = stripHtml(qpDecode(rawBody))
  const subjectFlat = subject.replace(/\s+/g, "")
  const bodyFlat = body.replace(/\s+/g, " ")
  const out: ExtractedInvoiceFields = {
    subject,
    invoiceNo: "",
    date: "",
    amount: 0,
    netAmount: 0,
    taxAmount: 0,
    seller: "",
    buyer: "",
    companies: [],
  }
  for (const re of REG.invoiceNo) {
    const m = subjectFlat.match(re) ?? bodyFlat.match(re)
    if (m) {
      out.invoiceNo = m[1]
      break
    }
  }
  for (const re of REG.date) {
    const m = bodyFlat.match(re) ?? subjectFlat.match(re)
    if (m) {
      out.date = `${m[1]}-${pad(m[2])}-${pad(m[3])}`
      break
    }
  }
  for (const re of REG.amount) {
    const m = bodyFlat.match(re)
    if (m) {
      const v = parseFloat(m[1].replace(/,/g, ""))
      if (Number.isFinite(v)) {
        out.amount = v
        break
      }
    }
  }
  for (const key of ["netAmount", "taxAmount"] as const) {
    for (const re of REG[key]) {
      const m = bodyFlat.match(re)
      if (m) {
        const v = parseFloat(m[1].replace(/,/g, ""))
        if (Number.isFinite(v)) {
          out[key] = v
          break
        }
      }
    }
  }
  if (!out.amount && out.netAmount && out.taxAmount) {
    out.amount = Math.round((out.netAmount + out.taxAmount) * 100) / 100
  }
  for (const re of REG.seller) {
    const m = bodyFlat.match(re)
    if (m) {
      out.seller = m[1]
      break
    }
  }
  for (const re of REG.buyer) {
    const m = bodyFlat.match(re)
    if (m) {
      out.buyer = m[1]
      break
    }
  }
  out.companies = Array.from(subject.matchAll(/【([^】]{4,40})】/g)).map((m) => m[1])
  if (!out.seller && out.companies.length) out.seller = out.companies[0]
  return out
}

/** 是否属于「发票类」邮件（本地过滤用：IMAP 服务端搜不了中文）。 */
export function looksLikeInvoice(subject: unknown, from: unknown): boolean {
  const s = `${decodeMimeHeader(subject ?? "")} ${String(from ?? "")}`
  return /数电票|发票|开具|对账/.test(s)
}
