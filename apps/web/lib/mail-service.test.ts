import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { prisma } from "@/lib/db"

import { hashPassword } from "./auth"
import {
  getMailOverview,
  parsePair,
  removeAccount,
  saveAccount,
} from "./mail-service"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const username = `mail_${suffix}`
let userId = 0
let otherUserId = 0

beforeAll(async () => {
  vi.stubEnv("SETTINGS_ENC_KEY", "abcdef0123456789".repeat(4))
  const user = await prisma.user.create({
    data: {
      username,
      name: "邮箱测试",
      passwordHash: await hashPassword("x-pass-123"),
      role: "viewer",
      status: "approved",
    },
  })
  userId = user.id
  const other = await prisma.user.create({
    data: {
      username: `${username}_other`,
      name: "另一人",
      passwordHash: await hashPassword("x-pass-123"),
      role: "viewer",
      status: "approved",
    },
  })
  otherUserId = other.id
})

afterAll(async () => {
  const accounts = await prisma.ledgerMailAccount.findMany({
    where: { userId: { in: [userId, otherUserId] } },
    select: { id: true },
  })
  const ids = accounts.map((a) => a.id)
  if (ids.length) {
    await prisma.ledgerMailMessage.deleteMany({ where: { accountId: { in: ids } } })
    await prisma.ledgerMailAccount.deleteMany({ where: { id: { in: ids } } })
  }
  await prisma.user.deleteMany({ where: { id: { in: [userId, otherUserId] } } })
  vi.unstubAllEnvs()
})

describe("mail-service 绑定与解绑", () => {
  it("只收密文、总览不回显凭据", async () => {
    const id = await saveAccount({
      userId,
      provider: "qq",
      username: `box-${suffix}@qq.com`,
      secret: "auth-code-plain-123",
    })
    const row = await prisma.ledgerMailAccount.findUnique({ where: { id } })
    expect(row?.secretEnc).toMatch(/^enc:v1:/)
    expect(row?.secretEnc).not.toContain("auth-code-plain-123")

    const overview = await getMailOverview(userId)
    expect(overview.accounts).toHaveLength(1)
    expect(overview.accounts[0]).toMatchObject({
      providerName: "QQ 邮箱",
      host: "imap.qq.com",
      port: 993,
      username: `box-${suffix}@qq.com`,
      messages: 0,
      matched: 0,
      lastError: "",
    })
    expect(JSON.stringify(overview)).not.toContain("auth-code-plain-123")
    expect(JSON.stringify(overview)).not.toContain("secret")
    expect(overview.providers.some((p) => p.id === "qq")).toBe(true)
  })

  it("换绑另一个地址 = 替换旧绑定并清掉旧邮件元数据", async () => {
    const before = (await getMailOverview(userId)).accounts[0]
    await prisma.ledgerMailMessage.create({
      data: {
        accountId: before.id,
        userId,
        uid: 7,
        subject: "数电票通知",
        invoiceNo: "26657000000085698170",
        matchedBillcode: "26657000000085698170",
        matchKind: "invoice_no",
      },
    })
    const newId = await saveAccount({
      userId,
      provider: "163",
      username: `box2-${suffix}@163.com`,
      secret: "auth-code-plain-456",
    })
    expect(newId).not.toBe(before.id)
    const overview = await getMailOverview(userId)
    expect(overview.accounts).toHaveLength(1)
    expect(overview.accounts[0].username).toBe(`box2-${suffix}@163.com`)
    expect(overview.accounts[0].messages).toBe(0)
    expect(
      await prisma.ledgerMailMessage.count({ where: { accountId: before.id } })
    ).toBe(0)
  })

  it("只能解绑自己的邮箱；解绑连带删邮件元数据", async () => {
    const account = (await getMailOverview(userId)).accounts[0]
    const forbidden = await removeAccount(otherUserId, account.id)
    expect(forbidden).toMatchObject({ ok: false, status: 403 })

    const ok = await removeAccount(userId, account.id)
    expect(ok).toEqual({ ok: true, removed: 1 })
    expect((await getMailOverview(userId)).accounts).toHaveLength(0)
  })

  it("拒绝缺失字段与非授权码邮箱", async () => {
    await expect(
      saveAccount({ userId, provider: "qq", username: "", secret: "x" })
    ).rejects.toThrow("缺少邮箱账号")
    await expect(
      saveAccount({ userId, provider: "qq", username: "a@qq.com", secret: "" })
    ).rejects.toThrow("缺少授权码")
    await expect(
      saveAccount({ userId, provider: "gmail", username: "a@gmail.com", secret: "x" })
    ).rejects.toThrow("OAuth2")
    await expect(
      saveAccount({
        userId,
        provider: "imap-custom",
        host: "127.0.0.1",
        port: 993,
        username: "a@qq.com",
        secret: "x",
      })
    ).rejects.toThrow("禁止连接内网或回环地址")
    await expect(
      saveAccount({
        userId,
        provider: "imap-custom",
        host: "192.168.1.5",
        port: 993,
        username: "a@qq.com",
        secret: "x",
      })
    ).rejects.toThrow("禁止连接内网或回环地址")
    await expect(
      saveAccount({
        userId,
        provider: "imap-custom",
        host: "imap.qq.com",
        port: 18080,
        username: "a@qq.com",
        secret: "x",
      })
    ).rejects.toThrow("不支持的 IMAP 端口")
  })
})

describe("mail-service parsePair", () => {
  it("从 HEADER/TEXT 字面量抽出主题、发件人与发票字段", () => {
    const b64 = (t: string) => `=?UTF-8?B?${Buffer.from(t, "utf8").toString("base64")}?=`
    const head = Buffer.from(
      `From: bgcas@baosteel.com\r\nSubject: ${b64("您收到一张【测试钢铁有限公司】开具的数电票")}【发票号码:26657000000085698170】\r\nDate: Mon, 12 Oct 2026 09:00:00 +0800\r\n`,
      "utf8"
    )
    const body = Buffer.from(
      "开票日期:2026-10-12 价税合计:1000.00 销售方名称:测试钢铁有限公司 购买方名称:我方公司",
      "utf8"
    )
    const rec = parsePair(head, body)
    expect(rec.from).toBe("bgcas@baosteel.com")
    expect(rec.subject).toContain("测试钢铁有限公司")
    expect(rec.invoiceNo).toBe("26657000000085698170")
    expect(rec.date).toBe("2026-10-12")
    expect(rec.amount).toBeCloseTo(1000, 2)
    expect(rec.seller).toBe("测试钢铁有限公司")
    expect(rec.buyer).toBe("我方公司")
  })
})
