// @vitest-environment node
import { mkdir, rm, symlink, writeFile } from "node:fs/promises"
import path from "node:path"

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/require-session", () => ({
  requireSession: vi.fn(async () => null),
}))

import { GET } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const uploadsRoot = path.join(process.cwd(), "data", "uploads")
const supplierDirName = `__test_visit_${suffix}`
const supplierDir = path.join(uploadsRoot, "suppliers", supplierDirName)
const visitsDir = path.join(supplierDir, "visits")
const outsideFile = path.join(uploadsRoot, `__test_outside_${suffix}.jpg`)
const certFile = path.join(supplierDir, "cert.jpg")
const validPhoto = path.join(visitsDir, "site.jpg")
const symlinkOutside = path.join(visitsDir, "escape-outside.jpg")
const symlinkCert = path.join(visitsDir, "escape-cert.jpg")

function req(file: string) {
  return new Request(
    `http://localhost/api/suppliers/visit-photo?file=${encodeURIComponent(file)}`
  )
}

beforeAll(async () => {
  await mkdir(visitsDir, { recursive: true })
  await writeFile(validPhoto, Buffer.from([0xff, 0xd8, 0xff, 0xd9]))
  await writeFile(outsideFile, Buffer.from("secret-ledger-attachment"))
  await writeFile(certFile, Buffer.from("supplier-cert-image"))
  await symlink(outsideFile, symlinkOutside)
  await symlink(certFile, symlinkCert)
})

afterAll(async () => {
  await rm(supplierDir, { recursive: true, force: true })
  await rm(outsideFile, { force: true })
})

describe("GET /api/suppliers/visit-photo 路径围栏与 realpath 校验（F-04）", () => {
  it("合法的 suppliers/<供应商>/visits/<图片> 正常返回 200", async () => {
    const res = await GET(req(`suppliers/${supplierDirName}/visits/site.jpg`))
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("image/jpeg")
    expect(res.headers.get("x-content-type-options")).toBe("nosniff")
    const buf = Buffer.from(await res.arrayBuffer())
    expect(buf).toEqual(Buffer.from([0xff, 0xd8, 0xff, 0xd9]))
  })

  it("拒绝跨模块路径、非 visits 目录、路径穿越与非法后缀（400）", async () => {
    const badPaths = [
      `__test_outside_${suffix}.jpg`,
      "ledger/invoices/2026/10/a.jpg",
      "standards/std.png",
      `suppliers/${supplierDirName}/cert.jpg`,
      `suppliers/${supplierDirName}/visits/nested/a.jpg`,
      `suppliers/../__test_outside_${suffix}.jpg`,
      `suppliers/${supplierDirName}/visits/../cert.jpg`,
      `suppliers/${supplierDirName}/visits/note.txt`,
      `suppliers/${supplierDirName}\\visits\\site.jpg`,
      "",
    ]
    for (const p of badPaths) {
      const res = await GET(req(p))
      expect(res.status, `path=${p}`).toBe(400)
    }
  })

  it("realpath 拦截指向 data/uploads/suppliers 外部或 visits 目录外的符号链接（400）", async () => {
    const resOutside = await GET(
      req(`suppliers/${supplierDirName}/visits/escape-outside.jpg`)
    )
    expect(resOutside.status).toBe(400)

    const resCert = await GET(
      req(`suppliers/${supplierDirName}/visits/escape-cert.jpg`)
    )
    expect(resCert.status).toBe(400)
  })

  it("模式合法但文件不存在返回 404", async () => {
    const res = await GET(req(`suppliers/${supplierDirName}/visits/missing.png`))
    expect(res.status).toBe(404)
  })
})
