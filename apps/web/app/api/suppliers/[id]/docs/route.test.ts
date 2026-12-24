// @vitest-environment node
// ⛔ 必须用 node 环境：jsdom 的 FormData/File 与 NextRequest(request.formData()) 的
//    undici 解析不兼容（本地抛「无法解析上传表单」、CI 又行为不同），两轮 CI 都栽在这。
//   node 环境下用原生 Request/FormData 走真实 multipart 解析，本地=CI 可靠一致。
import { access, rm } from "node:fs/promises"
import path from "node:path"

import { NextRequest } from "next/server"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { hashPassword, login, SESSION_COOKIE } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { DOC_ROOT } from "@/lib/supplier-doc-write"

import { POST } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
const adminName = `doc_admin_${suffix}`
const viewerName = `doc_viewer_${suffix}`
const supplierName = `资质上传测试供应商_${suffix}`

let adminCookie = ""
let viewerCookie = ""
let supplierId = 0
const createdDocIds: number[] = []
const createdFiles: string[] = []

/** 本地旧库可能没跑 db push（缺 version/audit_log），照 suppliers/[id] 测试先检测跳过。 */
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
      passwordHash: await hashPassword("doc-test-9"),
      name: username,
      role,
      status: "approved",
    },
  })
  const result = await login(username, "doc-test-9")
  if (!result.ok) throw new Error(result.error)
  return `${SESSION_COOKIE}=${result.token}`
}

beforeAll(async () => {
  if (!schemaReady) return
  adminCookie = await makeUser(adminName, "admin")
  viewerCookie = await makeUser(viewerName, "viewer")
  const created = await prisma.supplier.create({
    data: {
      id: 910000 + Math.floor(Math.random() * 80000),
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

afterAll(async () => {
  if (!schemaReady) return
  process.env.ALLOW_SUPPLIER_DOC_WRITES = "1"
  if (supplierId) {
    await prisma.auditLog.deleteMany({ where: { entity: "supplier_doc", entityId: { in: createdDocIds.map(String) } } })
    await prisma.supplierDoc.deleteMany({ where: { supplierId } })
    await prisma.supplier.delete({ where: { id: supplierId } }).catch(() => {})
  }
  for (const f of createdFiles) await rm(f, { force: true }).catch(() => {})
  await rm(path.join(DOC_ROOT, supplierName), { recursive: true, force: true }).catch(() => {})
  await prisma.session.deleteMany({
    where: { user: { username: { in: [adminName, viewerName] } } },
  })
  await prisma.user.deleteMany({ where: { username: { in: [adminName, viewerName] } } })
  delete process.env.ALLOW_SUPPLIER_DOC_WRITES
})

function multipart(
  fields: Record<string, string>,
  withFile = false,
  fileName = "营业执照.pdf",
  content = "%PDF-1.4 fake-pdf-content"
) {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.set(k, v)
  if (withFile) {
    form.set("file", new File([Buffer.from(content)], fileName, { type: "application/pdf" }))
  }
  return form
}

function post(form: FormData, cookie?: string, id = supplierId) {
  return POST(
    new NextRequest(`http://localhost/api/suppliers/${id}/docs`, {
      method: "POST",
      headers: cookie ? { cookie } : {},
      body: form,
    }),
    { params: Promise.resolve({ id: String(id) }) }
  )
}

describe.skipIf(!schemaReady)("资质写入接口闸门", () => {
  it("未登录 401", async () => {
    process.env.ALLOW_SUPPLIER_DOC_WRITES = "1"
    const res = await post(multipart({ type: "营业执照", name: "营业执照" }))
    expect(res.status).toBe(401)
  })

  it("viewer 403", async () => {
    process.env.ALLOW_SUPPLIER_DOC_WRITES = "1"
    const res = await post(multipart({ type: "营业执照", name: "营业执照" }), viewerCookie)
    expect(res.status).toBe(403)
  })

  it("开关未开 503", async () => {
    delete process.env.ALLOW_SUPPLIER_DOC_WRITES
    const res = await post(multipart({ type: "营业执照", name: "营业执照" }), adminCookie)
    expect(res.status).toBe(503)
  })

  it("type/name 全空 400", async () => {
    process.env.ALLOW_SUPPLIER_DOC_WRITES = "1"
    const res = await post(multipart({}), adminCookie)
    expect(res.status).toBe(400)
  })

  it("非法扩展名 400（不落盘、不写库）", async () => {
    process.env.ALLOW_SUPPLIER_DOC_WRITES = "1"
    const res = await post(multipart({ type: "营业执照", name: "营业执照" }, true, "bad.exe"), adminCookie)
    if (res.status !== 400) console.error("[调试] 非法扩展名响应:", res.status, await res.clone().text())
    expect(res.status).toBe(400)
  })

  it("伪装后缀（魔数不匹配）400（不落盘、不写库）", async () => {
    process.env.ALLOW_SUPPLIER_DOC_WRITES = "1"
    const res = await post(
      multipart({ type: "营业执照", name: "伪装PDF" }, true, "spoof.pdf", "MZ-not-a-pdf"),
      adminCookie
    )
    expect(res.status).toBe(400)
  })

  it("合法写入：supplier_doc + 审计 + 原件落盘都成功", async () => {
    process.env.ALLOW_SUPPLIER_DOC_WRITES = "1"
    const res = await post(
      multipart(
        {
          type: "ISO9001",
          name: "质量管理体系认证证书",
          issuedDate: "2024-03-01",
          expiryDate: "2026-08-15",
          note: "每年监督审核",
          docKind: "cert",
        },
        true,
        "iso9001.pdf"
      ),
      adminCookie
    )
    if (res.status !== 200) console.error("[调试] 合法写入响应:", res.status, await res.clone().text())
    expect(res.status).toBe(200)
    const body = (await res.json()) as { ok: boolean; doc: { id: number; filename: string } }
    expect(body.ok).toBe(true)
    createdDocIds.push(body.doc.id)
    // ⛔ 必须断言文件真的落盘——上次正是这里没断言，掩盖了 Node 22 下
    //    instanceof File 失败导致文件不落盘的问题（非法扩展名也误放行）。
    expect(body.doc.filename).toBeTruthy()
    const savedAt = path.join(DOC_ROOT, "..", body.doc.filename)
    createdFiles.push(savedAt)
    await expect(access(savedAt)).resolves.toBeUndefined()

    const doc = await prisma.supplierDoc.findUnique({ where: { id: body.doc.id } })
    expect(doc?.filename).toBe(body.doc.filename)
    expect(doc?.supplierId).toBe(supplierId)
    expect(doc?.expiryDate).toBe("2026-08-15")
    const audit = await prisma.auditLog.findFirst({
      where: { entity: "supplier_doc", entityId: String(body.doc.id) },
    })
    expect(audit?.action).toBe("create")
  })
})
