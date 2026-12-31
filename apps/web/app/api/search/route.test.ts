import { NextRequest } from "next/server"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { hashPassword } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { clearSearchCache } from "@/lib/search"

import { GET } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const keyword = `zzsearch${suffix}`
const idBase = 880000000 + Math.floor(Math.random() * 100000)
const username = `search_${suffix}`
const usernameOther = `search_other_${suffix}`
const usernameUnbound = `search_unbound_${suffix}`
const personA = `NC_A_${suffix}`
const personB = `NC_B_${suffix}`
let userId = 0
let userOtherId = 0
let userUnboundId = 0
const token = `search-${suffix}`
const tokenOther = `search-other-${suffix}`
const tokenUnbound = `search-unbound-${suffix}`

function get(q: string, cookie?: string) {
  return new NextRequest(`http://localhost/api/search?q=${encodeURIComponent(q)}`, {
    headers: cookie ? { cookie: `pc_sid=${cookie}` } : {},
  })
}

beforeAll(async () => {
  clearSearchCache()
  const pwd = await hashPassword("pass-12345")
  const [user, userOther, userUnbound] = await Promise.all([
    prisma.user.create({
      data: {
        username,
        name: "搜索测试A",
        passwordHash: pwd,
        role: "viewer",
        status: "approved",
        ncPerson: personA,
      },
    }),
    prisma.user.create({
      data: {
        username: usernameOther,
        name: "搜索测试B",
        passwordHash: pwd,
        role: "viewer",
        status: "approved",
        ncPerson: personB,
      },
    }),
    prisma.user.create({
      data: {
        username: usernameUnbound,
        name: "搜索测试未绑",
        passwordHash: pwd,
        role: "viewer",
        status: "approved",
        ncPerson: "",
      },
    }),
  ])
  userId = user.id
  userOtherId = userOther.id
  userUnboundId = userUnbound.id
  await prisma.session.createMany({
    data: [
      { token, userId, expiresAt: new Date(Date.now() + 3600_000) },
      { token: tokenOther, userId: userOtherId, expiresAt: new Date(Date.now() + 3600_000) },
      { token: tokenUnbound, userId: userUnboundId, expiresAt: new Date(Date.now() + 3600_000) },
    ],
  })
  await prisma.supplier.create({
    data: { id: idBase, name: `${keyword}供应商`, materials: `特种材料${suffix}`, status: "已定点" },
  })
  await prisma.inventoryItem.create({
    data: { kind: "raw", code: keyword, name: `${keyword}物料`, spec: "S1", categoryCode: "C1" },
  })
  await prisma.materialStandard.create({
    data: { materialName: `${keyword}材料`, grade: "G1", standardNo: `Q/${keyword}` },
  })
  await prisma.ledgerContract.createMany({
    data: [
      {
        pk: keyword,
        billcode: `HT-${keyword}-A`,
        name: `${keyword}合同A`,
        makerCode: personA,
        amountCents: BigInt(100),
      },
      {
        pk: `${keyword}-B`,
        billcode: `HT-${keyword}-B`,
        name: `${keyword}合同B`,
        makerCode: personB,
        amountCents: BigInt(200),
      },
      {
        pk: `${keyword}-EMPTY`,
        billcode: `HT-${keyword}-E`,
        name: `${keyword}无归属合同`,
        makerCode: "",
        amountCents: BigInt(300),
      },
    ],
  })
  await prisma.ledgerInvoice.createMany({
    data: [
      {
        pk: `inv-${keyword}`,
        billcode: `FP-${keyword}-A`,
        supplierName: `${keyword}发票商A`,
        bizCode: personA,
        amountCents: BigInt(100),
      },
      {
        pk: `inv-${keyword}-B`,
        billcode: `FP-${keyword}-B`,
        supplierName: `${keyword}发票商B`,
        bizCode: personB,
        amountCents: BigInt(200),
      },
      {
        pk: `inv-${keyword}-EMPTY`,
        billcode: `FP-${keyword}-E`,
        supplierName: `${keyword}无归属发票商`,
        bizCode: "",
        amountCents: BigInt(300),
      },
    ],
  })
  await prisma.qualityTest.create({
    data: { month: "2026-12", entrustNo: keyword, sampleName: `${keyword}样品`, sampleNo: "S1" },
  })
  await prisma.qualityTest.createMany({
    data: [
      {
        month: "2026-12",
        entrustNo: `QPREF${suffix.toUpperCase()}01`,
        sampleName: "前缀样品",
        sampleNo: "S1",
      },
      {
        month: "2026-12",
        entrustNo: `MID-QPREF${suffix.toUpperCase()}02`,
        sampleName: "中段样品",
        sampleNo: "S1",
      },
      {
        month: "2026-12",
        entrustNo: `OTHER${suffix.toUpperCase()}03`,
        sampleName: `QPREF${suffix.toUpperCase()}仅样品名`,
        sampleNo: "S1",
      },
    ],
  })
  await prisma.supplierVisit.create({
    data: { id: idBase + 1, title: `${keyword}考察`, supplier: `${keyword}供应商` },
  })
})

afterAll(async () => {
  await prisma.supplier.deleteMany({ where: { id: idBase } })
  await prisma.supplierVisit.deleteMany({ where: { id: idBase + 1 } })
  await prisma.inventoryItem.deleteMany({ where: { code: keyword } })
  await prisma.materialStandard.deleteMany({ where: { materialName: { contains: keyword } } })
  await prisma.ledgerContract.deleteMany({
    where: { pk: { in: [keyword, `${keyword}-B`, `${keyword}-EMPTY`] } },
  })
  await prisma.ledgerInvoice.deleteMany({
    where: { pk: { in: [`inv-${keyword}`, `inv-${keyword}-B`, `inv-${keyword}-EMPTY`] } },
  })
  await prisma.qualityTest.deleteMany({
    where: {
      entrustNo: {
        in: [
          keyword,
          `QPREF${suffix.toUpperCase()}01`,
          `MID-QPREF${suffix.toUpperCase()}02`,
          `OTHER${suffix.toUpperCase()}03`,
        ],
      },
    },
  })
  await prisma.session.deleteMany({
    where: { userId: { in: [userId, userOtherId, userUnboundId] } },
  })
  await prisma.user.deleteMany({
    where: { id: { in: [userId, userOtherId, userUnboundId] } },
  })
})

describe("/api/search", () => {
  it("未登录 401；空关键词返回空分组", async () => {
    expect((await GET(get(keyword))).status).toBe(401)
    const res = await GET(get("  ", token))
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({ ok: true, groups: [] })
  })

  it("按业务域分组返回结果，且合同/发票严格按 NC 工号分权，不串他人与缓存", async () => {
    clearSearchCache()
    const res = await GET(get(keyword, token))
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      ok: boolean
      groups: { key: string; label: string; items: { id: string; title: string; href: string }[] }[]
    }
    const keys = body.groups.map((g) => g.key)
    expect(keys).toEqual(
      expect.arrayContaining(["suppliers", "inventory", "standards", "contracts", "invoices", "quality", "visits"])
    )

    const byKey = Object.fromEntries(body.groups.map((g) => [g.key, g]))
    expect(byKey.suppliers.items[0]?.title).toContain(keyword)
    expect(byKey.suppliers.items[0]?.href).toContain("/ledger/suppliers?q=")
    expect(byKey.inventory.items[0]?.href).toMatch(/^\/entity\/material\/[^/]+$/)
    expect(byKey.standards.items[0]?.href).toMatch(/^\/ledger\/standards\/\d+$/)
    expect(byKey.contracts.items.map((i) => i.title)).toEqual([`${keyword}合同A`])
    expect(byKey.contracts.items[0]?.href).toContain("/ledger/records?type=contract&q=")
    expect(byKey.invoices.items.map((i) => i.title)).toEqual([`FP-${keyword}-A`])
    expect(byKey.invoices.items[0]?.href).toContain("/ledger/records?type=invoice&q=")
    expect(byKey.quality.items[0]?.href).toBe(`/analysis/quality/entrust/${keyword}`)
    expect(byKey.visits.items[0]?.href).toBe(`/ledger/suppliers/visits/${idBase + 1}`)

    // 紧接着用另一工号 B 搜同一关键词（测试缓存键隔离 + 分权）：只能看到 B 自己的合同/发票
    const resB = await GET(get(keyword, tokenOther))
    const bodyB = (await resB.json()) as typeof body
    const byKeyB = Object.fromEntries(bodyB.groups.map((g) => [g.key, g]))
    expect(byKeyB.contracts.items.map((i) => i.title)).toEqual([`${keyword}合同B`])
    expect(byKeyB.invoices.items.map((i) => i.title)).toEqual([`FP-${keyword}-B`])

    // 未绑定 NC 工号的用户搜同一关键词：可搜公共业务域，绝不返回任何合同/发票
    const resUnbound = await GET(get(keyword, tokenUnbound))
    const bodyUnbound = (await resUnbound.json()) as typeof body
    const keysUnbound = bodyUnbound.groups.map((g) => g.key)
    expect(keysUnbound).toEqual(
      expect.arrayContaining(["suppliers", "inventory", "standards", "quality", "visits"])
    )
    expect(keysUnbound).not.toContain("contracts")
    expect(keysUnbound).not.toContain("invoices")
  })

  it("页面分组按关键词命中，且普通用户看不到管理员专属页面", async () => {
    const res = await GET(get("产品库存", token))
    const body = (await res.json()) as { groups: { key: string; items: { title: string }[] }[] }
    expect(body.groups.find((g) => g.key === "pages")?.items[0]?.title).toBe("产品库存")

    const hidden = await GET(get("用户审批", token))
    const hiddenBody = (await hidden.json()) as { groups: { key: string; items: { title: string }[] }[] }
    expect(hiddenBody.groups.some((g) => g.key === "pages")).toBe(false)
  })

  it("质量检测按委托号前缀走索引匹配（支持小写查大写，不匹配中段和仅样品名）", async () => {
    clearSearchCache()
    const prefixLower = `qpref${suffix}`
    const res = await GET(get(prefixLower, token))
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      ok: boolean
      groups: { key: string; items: { title: string }[] }[]
    }
    const quality = body.groups.find((g) => g.key === "quality")
    expect(quality?.items.map((i) => i.title)).toEqual([`QPREF${suffix.toUpperCase()}01`])
  })

  it("单字符不查库；同一关键词 60s 内命中结果缓存", async () => {
    const one = await (await GET(get("产", token))).json()
    expect(one).toEqual({ ok: true, groups: [] })

    clearSearchCache()
    const first = await (await GET(get(keyword, token))).json()
    expect(first.groups.length).toBeGreaterThan(0)
    // 缓存命中时不会重新读库：删掉源行后第二次结果仍是第一次的快照。
    await prisma.supplier.delete({ where: { id: idBase } })
    const second = await (await GET(get(keyword, token))).json()
    expect(second.groups).toEqual(first.groups)
    clearSearchCache()
  })
})
