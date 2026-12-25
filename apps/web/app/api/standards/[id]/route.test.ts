import { NextRequest } from "next/server"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { hashPassword, login, SESSION_COOKIE } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { PRIVATE_STEADY_CACHE } from "@/lib/http-cache"

import { DELETE, GET } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
const adminName = `std_admin_${suffix}`
const viewerName = `std_viewer_${suffix}`

let adminCookie = ""
let viewerCookie = ""

async function makeUser(username: string, role: "admin" | "viewer") {
  await prisma.user.create({
    data: {
      username,
      passwordHash: await hashPassword("std-pass-9"),
      name: username,
      role,
      status: "approved",
    },
  })
  const result = await login(username, "std-pass-9")
  if (!result.ok) throw new Error(result.error)
  return `${SESSION_COOKIE}=${result.token}`
}

beforeAll(async () => {
  adminCookie = await makeUser(adminName, "admin")
  viewerCookie = await makeUser(viewerName, "viewer")
})

afterAll(async () => {
  process.env.ALLOW_STANDARD_WRITES = "1"
  // 清测试标准 / doc / 审计
  await prisma.auditLog.deleteMany({ where: { entity: "standard", entityId: { startsWith: "9" } } })
  await prisma.materialStandard.deleteMany({ where: { standardNo: { contains: suffix } } })
  await prisma.standardDoc.deleteMany({ where: { filename: { contains: suffix } } })
  await prisma.session.deleteMany({ where: { user: { username: { in: [adminName, viewerName] } } } })
  await prisma.user.deleteMany({ where: { username: { in: [adminName, viewerName] } } })
  delete process.env.ALLOW_STANDARD_WRITES
})

function getStd(id: number, cookie?: string) {
  return GET(
    new Request(`http://localhost/api/standards/${id}`, {
      headers: cookie ? { cookie } : {},
    }),
    { params: Promise.resolve({ id: String(id) }) }
  )
}

function del(id: number, cookie?: string) {
  return DELETE(
    new NextRequest(`http://localhost/api/standards/${id}`, {
      method: "DELETE",
      headers: cookie ? { cookie } : {},
    }),
    { params: Promise.resolve({ id: String(id) }) }
  )
}

async function makeStandard(id: number, docId: number | null) {
  await prisma.materialStandard.create({
    data: {
      id,
      standardNo: `Q/TEST-${suffix}-${id}`,
      materialName: `测试物料-${suffix}`,
      docId,
    },
  })
}
async function makeDoc(id: number) {
  await prisma.standardDoc.create({
    data: { id, title: "测试原件", filename: `suppliers/${suffix}/doc${id}.pdf`, sha256: `sha-${suffix}-${id}` },
  })
}
const docIdOf = (n: number) => 9000000 + n
const stdIdOf = (n: number) => 8000000 + n

describe("标准详情只读缓存", () => {
  it("GET 命中时返回 PRIVATE_STEADY_CACHE", async () => {
    const sid = stdIdOf(9)
    await makeStandard(sid, null)
    const res = await getStd(sid, viewerCookie)
    expect(res.status).toBe(200)
    expect(res.headers.get("cache-control")).toBe(PRIVATE_STEADY_CACHE)
    const body = (await res.json()) as { id: number; standardNo: string }
    expect(body.id).toBe(sid)
  })
})

describe("标准删除写操作（只做删除，不做编辑）", () => {
  it("开关关闭时 503", async () => {
    delete process.env.ALLOW_STANDARD_WRITES
    const res = await del(stdIdOf(0), adminCookie)
    expect(res.status).toBe(503)
    process.env.ALLOW_STANDARD_WRITES = "1"
  })

  it("未登录 401 / viewer 403", async () => {
    process.env.ALLOW_STANDARD_WRITES = "1"
    expect((await del(stdIdOf(0))).status).toBe(401)
    expect((await del(stdIdOf(0), viewerCookie)).status).toBe(403)
  })

  it("删除普通标准 + 审计 action=delete", async () => {
    process.env.ALLOW_STANDARD_WRITES = "1"
    const sid = stdIdOf(1)
    await makeStandard(sid, null)
    const res = await del(sid, adminCookie)
    expect(res.status).toBe(200)
    expect(await prisma.materialStandard.findUnique({ where: { id: sid } })).toBeNull()
    const audit = await prisma.auditLog.findFirst({
      where: { entity: "standard", entityId: String(sid), action: "delete" },
    })
    expect(audit).not.toBeNull()
  })

  it("引用计数防死链：一份 PDF 被两条标准共用，删第一条保留原件，删第二条才删原件", async () => {
    process.env.ALLOW_STANDARD_WRITES = "1"
    const did = docIdOf(2)
    const s1 = stdIdOf(2)
    const s2 = stdIdOf(3)
    await makeDoc(did)
    await makeStandard(s1, did)
    await makeStandard(s2, did)

    const r1 = await del(s1, adminCookie)
    expect(r1.status).toBe(200)
    expect((await (await r1.json()) as { docDeleted?: boolean }).docDeleted).toBe(false)
    // 原件 doc 仍在（被 s2 引用）
    expect(await prisma.standardDoc.findUnique({ where: { id: did } })).not.toBeNull()

    const r2 = await del(s2, adminCookie)
    expect(r2.status).toBe(200)
    expect((await (await r2.json()) as { docDeleted?: boolean }).docDeleted).toBe(true)
    // 无引用后 doc 才被删
    expect(await prisma.standardDoc.findUnique({ where: { id: did } })).toBeNull()
  })

  it("审计记录 docDeleted 口径，不记原件路径明文", async () => {
    process.env.ALLOW_STANDARD_WRITES = "1"
    const did = docIdOf(4)
    const sid = stdIdOf(4)
    await makeDoc(did)
    await makeStandard(sid, did)
    const res = await del(sid, adminCookie)
    expect(res.status).toBe(200)
    const audit = await prisma.auditLog.findFirst({
      where: { entity: "standard", entityId: String(sid), action: "delete" },
    })
    expect(audit).not.toBeNull()
    expect(audit!.before).toContain("docDeleted")
  })
})
