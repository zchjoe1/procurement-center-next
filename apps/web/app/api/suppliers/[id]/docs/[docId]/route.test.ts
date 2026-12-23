import { NextRequest } from "next/server"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { hashPassword, login, SESSION_COOKIE } from "@/lib/auth"
import { prisma } from "@/lib/db"

import { DELETE } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
const adminName = `del_admin_${suffix}`
const viewerName = `del_viewer_${suffix}`
const supplierName = `删除测试供应商_${suffix}`

let adminCookie = ""
let viewerCookie = ""
let supplierId = 0
let docId = 0

const schemaReady = await (async () => {
  try {
    await prisma.$queryRaw`SELECT version FROM supplier LIMIT 1`
    await prisma.$queryRaw`SELECT id FROM audit_log LIMIT 1`
    await prisma.$queryRaw`SELECT id FROM supplier_doc LIMIT 1`
    return true
  } catch {
    return false
  }
})()

async function makeUser(username: string, role: "admin" | "viewer") {
  await prisma.user.create({
    data: {
      username,
      passwordHash: await hashPassword("del-test-9"),
      name: username,
      role,
      status: "approved",
    },
  })
  const result = await login(username, "del-test-9")
  if (!result.ok) throw new Error(result.error)
  return `${SESSION_COOKIE}=${result.token}`
}

beforeAll(async () => {
  if (!schemaReady) return
  adminCookie = await makeUser(adminName, "admin")
  viewerCookie = await makeUser(viewerName, "viewer")
  const supplier = await prisma.supplier.create({
    data: {
      id: 920000 + Math.floor(Math.random() * 70000),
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
  supplierId = supplier.id
  const max = await prisma.supplierDoc.aggregate({ _max: { id: true } })
  docId = (max._max.id ?? 0) + 1000
  await prisma.supplierDoc.create({
    data: {
      id: docId,
      supplierId,
      type: "营业执照",
      name: "待删除证书",
      filename: "",
      docKind: "cert",
    },
  })
})

afterAll(async () => {
  if (!schemaReady) return
  process.env.ALLOW_SUPPLIER_DOC_WRITES = "1"
  await prisma.auditLog.deleteMany({ where: { entity: "supplier_doc", entityId: String(docId) } })
  await prisma.supplierDoc.deleteMany({ where: { supplierId } })
  await prisma.supplier.delete({ where: { id: supplierId } }).catch(() => {})
  await prisma.session.deleteMany({
    where: { user: { username: { in: [adminName, viewerName] } } },
  })
  await prisma.user.deleteMany({ where: { username: { in: [adminName, viewerName] } } })
  delete process.env.ALLOW_SUPPLIER_DOC_WRITES
})

function del(cookie?: string, id = supplierId, d = docId) {
  return DELETE(
    new NextRequest(`http://localhost/api/suppliers/${id}/docs/${d}`, {
      method: "DELETE",
      headers: cookie ? { cookie } : {},
    }),
    { params: Promise.resolve({ id: String(id), docId: String(d) }) }
  )
}

describe.skipIf(!schemaReady)("资质删除接口闸门", () => {
  it("未登录 401", async () => {
    process.env.ALLOW_SUPPLIER_DOC_WRITES = "1"
    expect((await del()).status).toBe(401)
  })
  it("viewer 403", async () => {
    process.env.ALLOW_SUPPLIER_DOC_WRITES = "1"
    expect((await del(viewerCookie)).status).toBe(403)
  })
  it("开关未开 503", async () => {
    delete process.env.ALLOW_SUPPLIER_DOC_WRITES
    expect((await del(adminCookie)).status).toBe(503)
  })
  it("证件不属于该供应商 404", async () => {
    process.env.ALLOW_SUPPLIER_DOC_WRITES = "1"
    expect((await del(adminCookie, supplierId, docId + 99999)).status).toBe(404)
  })
  it("合法删除：记录消失 + 审计 delete", async () => {
    process.env.ALLOW_SUPPLIER_DOC_WRITES = "1"
    const res = await del(adminCookie)
    expect(res.status).toBe(200)
    expect(await prisma.supplierDoc.findUnique({ where: { id: docId } })).toBeNull()
    const audit = await prisma.auditLog.findFirst({
      where: { entity: "supplier_doc", entityId: String(docId), action: "delete" },
    })
    expect(audit).not.toBeNull()
  })
})
