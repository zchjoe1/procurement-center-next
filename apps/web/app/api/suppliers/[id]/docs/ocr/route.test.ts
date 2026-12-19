import { NextRequest } from "next/server"

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { hashPassword, login, SESSION_COOKIE } from "@/lib/auth"

const MOCK_ANSWER =
  '[{"supplier":"山西建元工贸有限公司","type":"营业执照","name":"营业执照","issued":"2023-06-01","expiry":"2027-06-01","note":""}]'

// mock 模型通道：不实际调用 3002、不花钱；返回固定识别结果。
vi.mock("@/lib/llm", () => ({
  llmKeyMissing: vi.fn(async () => false),
  callVisionLLM: vi.fn(async () => ({ ok: true, answer: MOCK_ANSWER })),
  callTextLLM: vi.fn(async () => ({ ok: true, answer: MOCK_ANSWER })),
}))

import { GET, POST } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
const adminName = `ocr_admin_${suffix}`
const viewerName = `ocr_viewer_${suffix}`

let adminCookie = ""
let viewerCookie = ""

async function makeUser(username: string, role: "admin" | "viewer") {
  const { prisma } = await import("@/lib/db")
  await prisma.user.create({
    data: {
      username,
      passwordHash: hashPassword("ocr-test-9"),
      name: username,
      role,
      status: "approved",
    },
  })
  const result = await login(username, "ocr-test-9")
  if (!result.ok) throw new Error(result.error)
  return `${SESSION_COOKIE}=${result.token}`
}

beforeAll(async () => {
  adminCookie = await makeUser(adminName, "admin")
  viewerCookie = await makeUser(viewerName, "viewer")
})

afterAll(async () => {
  const { prisma } = await import("@/lib/db")
  await prisma.session.deleteMany({
    where: { user: { username: { in: [adminName, viewerName] } } },
  })
  await prisma.user.deleteMany({
    where: { username: { in: [adminName, viewerName] } },
  })
})

function post(body: unknown, cookie?: string) {
  return POST(
    new NextRequest("http://localhost/api/suppliers/1/docs/ocr", {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "1" }) }
  )
}

function get(taskId: string, cookie?: string) {
  return GET(
    new NextRequest(`http://localhost/api/suppliers/1/docs/ocr?taskId=${taskId}`, {
      headers: cookie ? { cookie } : {},
    })
  )
}

const tinyPng =
  "data:image/png;base64," + Buffer.from("fake-png-bytes-for-validation").toString("base64")

describe("资质 OCR 接口（mock 模型，不真调）", () => {
  it("未登录 401", async () => {
    const res = await post({ mode: "image", dataUrl: tinyPng })
    expect(res.status).toBe(401)
  })

  it("viewer 403", async () => {
    const res = await post({ mode: "image", dataUrl: tinyPng }, viewerCookie)
    expect(res.status).toBe(403)
  })

  it("非法 mode 400", async () => {
    const res = await post({ mode: "xxx" }, adminCookie)
    expect(res.status).toBe(400)
  })

  it("图片格式不合法 400（非图片 dataUrl）", async () => {
    const res = await post({ mode: "image", dataUrl: "data:text/plain;base64,YWJj" }, adminCookie)
    expect(res.status).toBe(400)
  })

  it("admin 提交返回 taskId，轮询拿到归一化字段（不写库）", async () => {
    const res = await post({ mode: "image", dataUrl: tinyPng }, adminCookie)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { ok: boolean; taskId: string }
    expect(body.ok).toBe(true)
    expect(body.taskId).toBeTruthy()

    // 异步任务完成：轮询几次直到 done。
    let done: Record<string, unknown> | null = null
    for (let i = 0; i < 20; i++) {
      const g = await get(body.taskId, adminCookie)
      const j = (await g.json()) as Record<string, unknown>
      if (j.status === "done") {
        done = j
        break
      }
      await new Promise((r) => setTimeout(r, 10))
    }
    expect(done).not.toBeNull()
    const fields = (done!.fields as { supplier: string; type: string; issuedDate: string }[])[0]
    expect(fields.supplier).toBe("山西建元工贸有限公司")
    expect(fields.type).toBe("营业执照")
    expect(fields.issuedDate).toBe("2023-06-01")
  })

  it("不存在 taskId 404", async () => {
    const res = await get("no-such-task", adminCookie)
    expect(res.status).toBe(404)
  })
})
