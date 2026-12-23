import { NextRequest } from "next/server"

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { hashPassword, login, SESSION_COOKIE } from "@/lib/auth"
import { prisma } from "@/lib/db"

vi.mock("@/lib/llm", () => ({
  llmKeyMissing: vi.fn(async () => false),
  callVisionLLM: vi.fn(async () => ({ ok: false, message: "mock" })),
  callTextLLM: vi.fn(async () => ({ ok: false, message: "mock" })),
}))

import { GET, POST } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
const adminName = `ext_admin_${suffix}`
const admin2Name = `ext_admin2_${suffix}`
const viewerName = `ext_viewer_${suffix}`

let adminCookie = ""
let admin2Cookie = ""
let viewerCookie = ""

async function makeUser(username: string, role: "admin" | "viewer") {
  await prisma.user.create({
    data: {
      username,
      passwordHash: await hashPassword("extract-pass-9"),
      name: username,
      role,
      status: "approved",
    },
  })
  const result = await login(username, "extract-pass-9")
  if (!result.ok) throw new Error(result.error)
  return `${SESSION_COOKIE}=${result.token}`
}

function postRequest(cookie: string, body: unknown = { mode: "invalid" }) {
  return new NextRequest("http://localhost/api/standards/extract", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  })
}

function getRequest(cookie: string, taskId = "missing") {
  return new NextRequest(
    `http://localhost/api/standards/extract?taskId=${encodeURIComponent(taskId)}`,
    {
      method: "GET",
      headers: cookie ? { cookie } : undefined,
    }
  )
}

beforeAll(async () => {
  adminCookie = await makeUser(adminName, "admin")
  admin2Cookie = await makeUser(admin2Name, "admin")
  viewerCookie = await makeUser(viewerName, "viewer")
})

afterAll(async () => {
  await prisma.session.deleteMany({
    where: { user: { username: { in: [adminName, admin2Name, viewerName] } } },
  })
  await prisma.user.deleteMany({
    where: { username: { in: [adminName, admin2Name, viewerName] } },
  })
})

describe("/api/standards/extract 管理员权限门禁", () => {
  it("POST 未登录返回 401，viewer 返回 403，admin 放行", async () => {
    expect((await POST(postRequest(""))).status).toBe(401)
    expect((await POST(postRequest(viewerCookie))).status).toBe(403)
    const adminRes = await POST(postRequest(adminCookie))
    expect([401, 403]).not.toContain(adminRes.status)
    expect(adminRes.status).toBe(400)
  })

  it("GET 未登录返回 401，viewer 返回 403，admin 放行", async () => {
    expect((await GET(getRequest(""))).status).toBe(401)
    expect((await GET(getRequest(viewerCookie))).status).toBe(403)
    const adminRes = await GET(getRequest(adminCookie))
    expect([401, 403]).not.toContain(adminRes.status)
    expect(adminRes.status).toBe(404)
  })

  it("taskId 使用强随机 UUID，且跨管理员不可越权轮询", async () => {
    const res = await POST(
      postRequest(adminCookie, {
        mode: "text",
        text: "Q/DGS B 201-2025 萤石原材料采购技术标准化学成分及粒度指标说明文本内容",
      })
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { ok: boolean; taskId: string }
    expect(body.ok).toBe(true)
    expect(body.taskId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    )

    expect((await GET(getRequest(adminCookie, body.taskId))).status).toBe(200)
    expect((await GET(getRequest(admin2Cookie, body.taskId))).status).toBe(404)
  })
})
