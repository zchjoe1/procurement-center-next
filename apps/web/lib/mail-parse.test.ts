import { describe, expect, it } from "vitest"

import {
  decodeMimeHeader,
  extractInvoiceFields,
  looksLikeInvoice,
  MAIL_PROVIDERS,
  providerOf,
  providerOptions,
  qpDecode,
  stripHtml,
} from "./mail-parse"

const b64 = (text: string) => `=?UTF-8?B?${Buffer.from(text, "utf8").toString("base64")}?=`

describe("mail-parse 主题与正文解码", () => {
  it("解 RFC2047 编码字与折行拼接的中文主题", () => {
    const folded = `${b64("数电票")}\r\n ${b64("通知")}`
    expect(decodeMimeHeader(folded)).toBe("数电票通知")
  })

  it("解 quoted-printable 与软换行", () => {
    expect(qpDecode("=E5=BC=80=E7=A5=A8=\r\n=E6=97=A5=E6=9C=9F")).toBe("开票日期")
  })

  it("保留已是 Unicode 的正文，不被再次回转成乱码", () => {
    expect(qpDecode("开票日期:2026-10-12 价税合计:100.00")).toContain("开票日期")
  })

  it("HTML 去标签并解实体", () => {
    expect(stripHtml("<div>销售方&nbsp;名称：<b>甲公司</b></div>")).toBe(
      "销售方 名称： 甲公司"
    )
  })
})

describe("mail-parse 发票要素抽取", () => {
  const subject =
    "您收到一张【新疆八一钢铁股份有限公司】开具的数电票【发票号码:26657000000085698170】，请查收"
  const body = `<html><body><p>发票号码:26657000000085698170<br/>开票日期:2026-10-12<br/>价税合计:230,313.20<br/>税额:26,496.21<br/>金额:203,816.99<br/>销售方名称:新疆八一钢铁股份有限公司<br/>购买方名称:自贡硬质合金有限责任公司</p></body></html>`

  it("从主题 + 正文抽号码/日期/金额/销售方/购买方", () => {
    const f = extractInvoiceFields({ subject, text: body })
    expect(f.subject).toBe(subject)
    expect(f.invoiceNo).toBe("26657000000085698170")
    expect(f.date).toBe("2026-10-12")
    expect(f.amount).toBeCloseTo(230313.2, 2)
    expect(f.netAmount).toBeCloseTo(203816.99, 2)
    expect(f.taxAmount).toBeCloseTo(26496.21, 2)
    expect(f.seller).toBe("新疆八一钢铁股份有限公司")
    expect(f.buyer).toBe("自贡硬质合金有限责任公司")
    expect(f.companies[0]).toBe("新疆八一钢铁股份有限公司")
  })

  it("只有金额 + 税额时用两者相加兜底合计", () => {
    const f = extractInvoiceFields({
      subject: "数电票",
      text: "发票号码:26657000000085698170 金额:100.00 税额:13.00 销售方名称:测试有限公司",
    })
    expect(f.amount).toBeCloseTo(113, 2)
  })

  it("抽不到就留空，绝不猜", () => {
    const f = extractInvoiceFields({ subject: "会议通知", text: "周五下午开会" })
    expect(f.invoiceNo).toBe("")
    expect(f.amount).toBe(0)
    expect(f.seller).toBe("")
  })

  it("识别发票类邮件", () => {
    expect(looksLikeInvoice(subject, "bgcas@baosteel.com")).toBe(true)
    expect(looksLikeInvoice("会议通知", "hr@example.com")).toBe(false)
  })
})

describe("mail-parse 邮箱预设", () => {
  it("QQ 邮箱预设走授权码 IMAP 993", () => {
    expect(providerOf("qq")).toMatchObject({
      host: "imap.qq.com",
      port: 993,
      auth: "app-password",
    })
  })

  it("未知 id 退回手填 IMAP；Outlook 标 oauth2 说明不支持直连", () => {
    expect(providerOf("nope").host).toBe("")
    expect(MAIL_PROVIDERS.outlook.auth).toBe("oauth2")
    expect(providerOptions().some((p) => p.id === "qq" && p.hint.length > 0)).toBe(true)
  })
})
