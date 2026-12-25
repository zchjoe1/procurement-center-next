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
let userId = 0
const token = `search-${suffix}`

function get(q: string, cookie?: string) {
  return new NextRequest(`http://localhost/api/search?q=${encodeURIComponent(q)}`, {
    headers: cookie ? { cookie: `pc_sid=${cookie}` } : {},
  })
}

beforeAll(async () => {
  clearSearchCache()
  const user = await prisma.user.create({
    data: {
      username,
      name: "搜索测试",
      passwordHash: await hashPassword("pass-12345"),
      role: "viewer",
      status: "approved",
    },
  })
  userId = user.id
  await prisma.session.create({
    data: { token, userId, expiresAt: new Date(Date.now() + 3600_000) },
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
  await prisma.ledgerContract.create({
    data: { pk: keyword, billcode: `HT-${keyword}`, name: `${keyword}合同`, amountCents: BigInt(100) },
  })
  await prisma.ledgerInvoice.create({
    data: { pk: `inv-${keyword}`, billcode: `FP-${keyword}`, supplierName: `${keyword}发票商`, amountCents: BigInt(100) },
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
  await prisma.ledgerContract.deleteMany({ where: { pk: keyword } })
  await prisma.ledgerInvoice.deleteMany({ where: { pk: `inv-${keyword}` } })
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
  await prisma.session.deleteMany({ where: { userId } })
  await prisma.user.deleteMany({ where: { id: userId } })
})

describe("/api/search", () => {
  it("未登录 401；空关键词返回空分组", async () => {
    expect((await GET(get(keyword))).status).toBe(401)
    const res = await GET(get("  ", token))
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({ ok: true, groups: [] })
  })

  it("按业务域分组返回供应商、库存物料、标准、合同、发票、质量、考察结果", async () => {
    const res = await GET(get(keyword, token))
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      ok: boolean
      groups: { key: string; label: string; items: { title: string; href: string }[] }[]
    }
    const keys = body.groups.map((g) => g.key)
    expect(keys).toEqual(
      expect.arrayContaining(["suppliers", "inventory", "standards", "contracts", "invoices", "quality", "visits"])
    )

    const byKey = Object.fromEntries(body.groups.map((g) => [g.key, g]))
    expect(byKey.suppliers.items[0]?.title).toContain(keyword)
    expect(byKey.suppliers.items[0]?.href).toContain("/ledger/suppliers?q=")
    expect(byKey.inventory.items[0]?.href).toBe(`/inventory/material?q=${encodeURIComponent(`${keyword}物料`)}`)
    expect(byKey.standards.items[0]?.href).toMatch(/^\/ledger\/standards\/\d+$/)
    expect(byKey.contracts.items[0]?.href).toContain("/ledger/records?type=contract&q=")
    expect(byKey.invoices.items[0]?.href).toContain("/ledger/records?type=invoice&q=")
    expect(byKey.quality.items[0]?.href).toBe(`/analysis/quality/entrust/${keyword}`)
    expect(byKey.visits.items[0]?.href).toBe(`/ledger/suppliers/visits/${idBase + 1}`)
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
