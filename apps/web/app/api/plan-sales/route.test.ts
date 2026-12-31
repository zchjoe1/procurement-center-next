// @vitest-environment node
import { mkdtemp, rm, stat } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { NextRequest } from "next/server"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { hashPassword, login, SESSION_COOKIE } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { buildXlsxBytes } from "@/features/reports-plan/xlsx-export"
import { salesPlanPaths } from "@/features/reports-plan/sales-plan-storage"
import { POST } from "./route"

const planMocks = vi.hoisted(() => ({
  invalidatePlanCache: vi.fn(),
  buildRebuildPlanData: vi.fn(),
  getLastPlanRefreshError: vi.fn(),
}))
vi.mock("@/features/reports-plan/rebuild-plan-data", () => ({
  invalidatePlanCache: planMocks.invalidatePlanCache,
  buildRebuildPlanData: planMocks.buildRebuildPlanData,
  getLastPlanRefreshError: planMocks.getLastPlanRefreshError,
}))

const CATEGORIES: [string, number][] = [
  ["普通", 28838],
  ["低氢", 47000],
  ["不锈钢", 5600],
  ["铸铁", 17.85],
  ["纯镍", 66.7],
  ["堆焊", 96.4],
  ["耐热", 4700],
  ["低温", 220.5],
  ["低合金钢药芯焊丝（本部产）", 8990],
  ["不锈钢药芯焊丝", 1289],
  ["有色焊丝", 636],
  ["烧结焊剂（本部产）", 4500],
  ["焊带", 288],
]

function planBytes(category = "普通", volume = 28838) {
  const rows: (string | number | null)[][] = [
    ["地区分布量（吨）"],
    ["片区", "合计"],
    ...CATEGORIES.map(([name, v]) => [name, name === category ? volume : v]),
  ]
  const total = rows.slice(2).reduce((sum, r) => sum + Number(r[1]), 0)
  rows.push(["合计", total])
  return buildXlsxBytes([{ name: "地区分布量", rows }])
}

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
const adminName = `sales_admin_${suffix}`
const viewerName = `sales_viewer_${suffix}`
let adminCookie = ""
let viewerCookie = ""
let root = ""
let originalSnapshot: Awaited<ReturnType<typeof prisma.salesPlanSnapshot.findUnique>> = null

async function makeUser(username: string, role: "admin" | "viewer") {
  await prisma.user.create({
    data: {
      username,
      passwordHash: await hashPassword("sales-pass-9"),
      name: username,
      role,
      status: "approved",
    },
  })
  const result = await login(username, "sales-pass-9")
  if (!result.ok) throw new Error(result.error)
  return `${SESSION_COOKIE}=${result.token}`
}

function uploadRequest(opts: { cookie?: string; mode: string; bytes?: Uint8Array; filename?: string }) {
  const boundary = "----pcn-sales-boundary"
  const parts: Buffer[] = []
  const push = (data: string | Buffer) => {
    parts.push(Buffer.isBuffer(data) ? data : Buffer.from(data, "utf8"))
  }
  push(`--${boundary}\r\nContent-Disposition: form-data; name="mode"\r\n\r\n${opts.mode}\r\n`)
  const filename = opts.filename ?? "sales-plan.xlsx"
  push(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n`
  )
  push(Buffer.from(opts.bytes ?? planBytes()))
  push(`\r\n--${boundary}--\r\n`)
  const body = Buffer.concat(parts)
  return new NextRequest("http://localhost/api/plan-sales", {
    method: "POST",
    headers: {
      "content-type": `multipart/form-data; boundary=${boundary}`,
      ...(opts.cookie ? { cookie: opts.cookie } : {}),
    },
    body,
  })
}

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "pcn-plan-sales-api-"))
  process.env.PLAN_SALES_DATA_DIR = root
  originalSnapshot = await prisma.salesPlanSnapshot.findUnique({ where: { year: 2027 } })
  adminCookie = await makeUser(adminName, "admin")
  viewerCookie = await makeUser(viewerName, "viewer")
})

beforeEach(() => {
  planMocks.invalidatePlanCache.mockReset()
  planMocks.buildRebuildPlanData.mockReset().mockResolvedValue(undefined)
  planMocks.getLastPlanRefreshError.mockReset().mockReturnValue(null)
})

afterAll(async () => {
  delete process.env.PLAN_SALES_DATA_DIR
  await rm(root, { recursive: true, force: true })
  // 不污染本地真实库：测试后恢复原有销售计划快照
  if (originalSnapshot) {
    await prisma.salesPlanSnapshot.upsert({
      where: { year: 2027 },
      create: originalSnapshot,
      update: originalSnapshot,
    })
  } else {
    await prisma.salesPlanSnapshot.deleteMany({ where: { year: 2027 } })
  }
  await prisma.session.deleteMany({
    where: { user: { username: { in: [adminName, viewerName] } } },
  })
  await prisma.user.deleteMany({ where: { username: { in: [adminName, viewerName] } } })
})

describe("POST /api/plan-sales", () => {
  it("未登录 401、viewer 403", async () => {
    const anon = await POST(uploadRequest({ mode: "preview" }))
    expect(anon.status).toBe(401)
    const viewer = await POST(uploadRequest({ mode: "preview", cookie: viewerCookie }))
    expect(viewer.status).toBe(403)
  })

  it("preview 只解析不写盘、不失效缓存也不触发重算", async () => {
    const res = await POST(uploadRequest({ mode: "preview", cookie: adminCookie }))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.preview.totalVolume).toBe(102242.45)
    expect(data.preview.groups.find((g: { key: string }) => g.key === "盘条H08A").target).toBe(20186.6)
    expect(planMocks.invalidatePlanCache).not.toHaveBeenCalled()
    expect(planMocks.buildRebuildPlanData).not.toHaveBeenCalled()
    const paths = salesPlanPaths(root)
    await expect(stat(paths.jsonPath)).rejects.toThrow()
    expect(await prisma.salesPlanSnapshot.findUnique({ where: { year: 2027 } })).toBeNull()
  })

  it("save 写盘、重新解析、失效缓存并等待强制新构建（新销量立即生效）", async () => {
    // 让强制重算挂起，确认路由是等待新构建完成后才返回
    let releaseBuild: (() => void) | null = null
    planMocks.buildRebuildPlanData.mockImplementation(
      () => new Promise<void>((resolve) => { releaseBuild = resolve })
    )
    const pending = POST(
      uploadRequest({
        mode: "save",
        cookie: adminCookie,
        bytes: planBytes("普通", 30000),
      })
    )
    // 轮询直到走到强制重算
    for (let i = 0; i < 100 && !releaseBuild; i++) {
      await new Promise((r) => setTimeout(r, 10))
    }
    expect(releaseBuild).not.toBeNull()
    expect(planMocks.invalidatePlanCache).toHaveBeenCalledTimes(1)
    expect(planMocks.buildRebuildPlanData).toHaveBeenCalledWith(true)
    releaseBuild!()
    const res = await pending
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.warning).toBeUndefined()
    expect(data.preview.groups.find((g: { key: string }) => g.key === "盘条H08A").target).toBe(21000)
    expect(data.saved.originalName).toBe("sales-plan.xlsx")
    expect(data.saved.uploadedBy).toBe(adminName)
    const row = await prisma.salesPlanSnapshot.findUnique({ where: { year: 2027 } })
    expect(row).not.toBeNull()
    const json = JSON.parse(row!.dataJson)
    expect(json.year).toBe(2027)
    expect(json.categories.find((c: { category: string }) => c.category === "普通").volume).toBe(30000)
    await expect(stat(salesPlanPaths(root).jsonPath)).rejects.toThrow()
  })

  it("保存成功但强制重算失败/回退时返回 200 + warning，计划仍已保存", async () => {
    planMocks.buildRebuildPlanData.mockRejectedValueOnce(new Error("bridge down"))
    const res = await POST(
      uploadRequest({ mode: "save", cookie: adminCookie, bytes: planBytes("普通", 31000) })
    )
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.ok).toBe(true)
    expect(data.warning).toMatch(/计划重算失败/)
    const row = await prisma.salesPlanSnapshot.findUnique({ where: { year: 2027 } })
    const json = JSON.parse(row!.dataJson)
    expect(json.categories.find((c: { category: string }) => c.category === "普通").volume).toBe(31000)

    // 强制构建回退旧快照（不抛错）但记录了上次错误 → 同样带 warning
    planMocks.buildRebuildPlanData.mockResolvedValueOnce(undefined)
    planMocks.getLastPlanRefreshError.mockReturnValueOnce("bridge timeout")
    const res2 = await POST(
      uploadRequest({ mode: "save", cookie: adminCookie, bytes: planBytes("普通", 32000) })
    )
    expect(res2.status).toBe(200)
    expect((await res2.json()).warning).toMatch(/计划重算失败/)
  })

  it("非 .xlsx 文件返回 400 中文错误；解析失败返回 400", async () => {
    const badExt = await POST(
      uploadRequest({ mode: "preview", cookie: adminCookie, filename: "plan.xls" })
    )
    expect(badExt.status).toBe(400)
    expect((await badExt.json()).error).toMatch(/仅支持 \.xlsx/)

    const badBytes = await POST(
      uploadRequest({
        mode: "preview",
        cookie: adminCookie,
        filename: "broken.xlsx",
        bytes: new Uint8Array([1, 2, 3, 4]),
      })
    )
    expect(badBytes.status).toBe(400)
    expect((await badBytes.json()).error).toMatch(/不是有效的 xlsx/)
  })
})
