import { NextRequest } from "next/server"

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"

import { hashPassword, login, SESSION_COOKIE } from "@/lib/auth"
import { prisma } from "@/lib/db"

import { PATCH } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
const adminName = `sw_admin_${suffix}`
const viewerName = `sw_viewer_${suffix}`
const supplierName = `写入测试供应商_${suffix}`

let adminCookie = ""
let viewerCookie = ""
let supplierId = 0

function patchRequest({
  body,
  cookie,
  id = supplierId,
}: {
  body?: unknown
  cookie?: string
  id?: number
}) {
  return PATCH(
    new NextRequest(`http://localhost/api/suppliers/${id}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body ?? {}),
    }),
    { params: Promise.resolve({ id: String(id) }) }
  )
}

async function makeUser(username: string, role: "admin" | "viewer") {
  await prisma.user.create({
    data: {
      username,
      passwordHash: await hashPassword("supplier-write-9"),
      name: username,
      role,
      status: "approved",
    },
  })
  const result = await login(username, "supplier-write-9")
  if (!result.ok) throw new Error(result.error)
  return `${SESSION_COOKIE}=${result.token}`
}

const validBody = () => ({
  category: "B",
  status: "已定点" as const,
  contact: "张三",
  phone: "13900001111",
  address: "辽宁省锦州市太和区",
  materials: "钛铁、萤石",
  version: 0,
})

/**
 * 本地旧库还没跑 db push 时（没有 audit_log / supplier.version），这套用例跳过，
 * 而不是让默认 `pnpm test` 硬失败；CI 的空库由 db push 建好 schema，会真跑。
 */
const schemaReady = await (async () => {
  try {
    await prisma.$queryRaw`SELECT version FROM supplier LIMIT 1`
    await prisma.$queryRaw`SELECT id FROM audit_log LIMIT 1`
    return true
  } catch {
    return false
  }
})()

beforeAll(async () => {
  if (!schemaReady) return
  adminCookie = await makeUser(adminName, "admin")
  viewerCookie = await makeUser(viewerName, "viewer")
  // Supplier.id 没有自增，显式给一个不会与真实 269 家冲突的段。
  const created = await prisma.supplier.create({
    data: {
      id: 900000 + Math.floor(Math.random() * 90000),
      name: supplierName,
      category: "",
      status: "非定点",
      designated: "非定点",
      contact: "",
      address: "",
      materials: "",
      version: 0,
    },
  })
  supplierId = created.id
})

afterEach(() => {
  delete process.env.ALLOW_SUPPLIER_WRITES
})

afterAll(async () => {
  if (!schemaReady) return
  process.env.ALLOW_SUPPLIER_WRITES = "1"
  await prisma.auditLog.deleteMany({ where: { entityId: String(supplierId) } })
  await prisma.supplier.deleteMany({ where: { id: supplierId } })
  await prisma.session.deleteMany({
    where: { user: { username: { in: [adminName, viewerName] } } },
  })
  await prisma.user.deleteMany({
    where: { username: { in: [adminName, viewerName] } },
  })
  delete process.env.ALLOW_SUPPLIER_WRITES
})

describe.skipIf(!schemaReady)("PATCH /api/suppliers/[id] 写操作闸门", () => {
  it("未登录返回 401", async () => {
    process.env.ALLOW_SUPPLIER_WRITES = "1"
    const res = await patchRequest({ body: validBody() })
    expect(res.status).toBe(401)
  })

  it("viewer 返回 403（即使开关打开）", async () => {
    process.env.ALLOW_SUPPLIER_WRITES = "1"
    const res = await patchRequest({ body: validBody(), cookie: viewerCookie })
    expect(res.status).toBe(403)
  })

  it("总开关默认关：admin 得到 503 与可读提示", async () => {
    delete process.env.ALLOW_SUPPLIER_WRITES
    const res = await patchRequest({ body: validBody(), cookie: adminCookie })
    expect(res.status).toBe(503)
    const json = (await res.json()) as { ok: boolean; error: string }
    expect(json.ok).toBe(false)
    expect(json.error).toContain("ALLOW_SUPPLIER_WRITES")
  })

  it("字段非法返回 400（与前端同一份 schema）", async () => {
    process.env.ALLOW_SUPPLIER_WRITES = "1"
    const res = await patchRequest({
      body: { ...validBody(), category: "X" },
      cookie: adminCookie,
    })
    expect(res.status).toBe(400)
    const json = (await res.json()) as {
      ok: boolean
      issues?: { field: string }[]
    }
    expect(json.ok).toBe(false)
    expect(json.issues?.some((issue) => issue.field === "category")).toBe(true)
  })

  it("供应商不存在返回 404", async () => {
    process.env.ALLOW_SUPPLIER_WRITES = "1"
    const res = await patchRequest({
      body: validBody(),
      cookie: adminCookie,
      id: 987654,
    })
    expect(res.status).toBe(404)
  })

  it("版本不一致返回 409 并带最新值", async () => {
    process.env.ALLOW_SUPPLIER_WRITES = "1"
    const res = await patchRequest({
      body: { ...validBody(), version: 99 },
      cookie: adminCookie,
    })
    expect(res.status).toBe(409)
    const json = (await res.json()) as {
      conflict?: boolean
      supplier?: { version: number; name: string }
    }
    expect(json.conflict).toBe(true)
    expect(json.supplier?.name).toBe(supplierName)
    expect(json.supplier?.version).toBe(0)
  })
})

describe.skipIf(!schemaReady)("PATCH /api/suppliers/[id] 成功路径", () => {
  it("更新 6 个字段、同写 designated、版本 +1 并落审计", async () => {
    process.env.ALLOW_SUPPLIER_WRITES = "1"
    const res = await patchRequest({ body: validBody(), cookie: adminCookie })
    expect(res.status).toBe(200)
    const json = (await res.json()) as {
      ok: boolean
      supplier: { version: number; status: string; designated: string }
    }
    expect(json.ok).toBe(true)
    expect(json.supplier.version).toBe(1)
    expect(json.supplier.status).toBe("已定点")
    // designated 由 status 推导，两列必须同写。
    expect(json.supplier.designated).toBe("定点")

    const row = await prisma.supplier.findUnique({ where: { id: supplierId } })
    expect(row).toMatchObject({
      category: "B",
      contact: "张三",
      phone: "13900001111",
      address: "辽宁省锦州市太和区",
      materials: "钛铁、萤石",
      status: "已定点",
      designated: "定点",
      version: 1,
    })

    const logs = await prisma.auditLog.findMany({
      where: { entity: "supplier", entityId: String(supplierId) },
    })
    expect(logs).toHaveLength(1)
    const log = logs[0]
    expect(log.action).toBe("update")
    expect(log.actorName).toBe(adminName)
    const before = JSON.parse(log.before) as Record<string, string>
    const after = JSON.parse(log.after) as Record<string, string>
    expect(before.category).toBe("")
    expect(before.status).toBe("非定点")
    expect(before.phone).toBe("")
    expect(after.category).toBe("B")
    expect(after.status).toBe("已定点")
    expect(after.designated).toBe("定点")
    expect(after.phone).toBe("13900001111")
  })

  it("拿旧版本再保存返回 409（不覆盖）", async () => {
    process.env.ALLOW_SUPPLIER_WRITES = "1"
    const res = await patchRequest({ body: validBody(), cookie: adminCookie })
    expect(res.status).toBe(409)
    const row = await prisma.supplier.findUnique({ where: { id: supplierId } })
    expect(row?.version).toBe(1)
  })

  it("分级允许存回空串（未分级），不写 null/“未分级”", async () => {
    process.env.ALLOW_SUPPLIER_WRITES = "1"
    const res = await patchRequest({
      body: { ...validBody(), category: "", version: 1 },
      cookie: adminCookie,
    })
    expect(res.status).toBe(200)
    const row = await prisma.supplier.findUnique({ where: { id: supplierId } })
    expect(row?.category).toBe("")
    expect(row?.version).toBe(2)
  })
})
