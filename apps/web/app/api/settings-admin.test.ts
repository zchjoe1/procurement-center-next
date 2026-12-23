import { NextRequest } from "next/server"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { hashPassword, login, SESSION_COOKIE } from "@/lib/auth"
import { prisma } from "@/lib/db"

import { GET as getScheduler } from "./scheduler/route"
import { GET as getChannels } from "./settings/channels/route"

/**
 * 系统设置只给管理员：scheduler / channels 的 GET 也要 403 拦住 viewer，
 * admin 正常 200。写操作的 403 各有自己的用例，这里只管「读」。
 */

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const viewerName = `viewer_${suffix}`
const adminName = `admin_${suffix}`

let viewerCookie = ""
let adminCookie = ""

async function makeUser(username: string, role: "admin" | "viewer") {
  await prisma.user.create({
    data: {
      username,
      passwordHash: await hashPassword("test-pass-123"),
      name: username,
      role,
      status: "approved",
    },
  })
  const result = await login(username, "test-pass-123")
  if (!result.ok) throw new Error(`登录失败：${result.error}`)
  return `${SESSION_COOKIE}=${result.token}`
}

function request(path: string, cookie: string) {
  return new NextRequest(`http://localhost${path}`, { headers: { cookie } })
}

beforeAll(async () => {
  viewerCookie = await makeUser(viewerName, "viewer")
  adminCookie = await makeUser(adminName, "admin")
})

afterAll(async () => {
  await prisma.session.deleteMany({
    where: { user: { username: { in: [viewerName, adminName] } } },
  })
  await prisma.user.deleteMany({ where: { username: { in: [viewerName, adminName] } } })
})

describe("系统设置接口：仅 admin 可读", () => {
  it("viewer 读 /api/scheduler 返回 403", async () => {
    const res = await getScheduler(request("/api/scheduler", viewerCookie))
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.ok).toBe(false)
  })

  it("admin 读 /api/scheduler 返回 200", async () => {
    const res = await getScheduler(request("/api/scheduler", adminCookie))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.ok).toBe(true)
    expect(Array.isArray(body.jobs)).toBe(true)
  })

  it("viewer 读 /api/settings/channels 返回 403", async () => {
    const res = await getChannels(request("/api/settings/channels", viewerCookie))
    expect(res.status).toBe(403)
  })

  it("admin 读 /api/settings/channels 返回 200", async () => {
    const res = await getChannels(request("/api/settings/channels", adminCookie))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.ok).toBe(true)
  })

  it("未登录读设置接口返回 401（不是 307）", async () => {
    const res = await getScheduler(request("/api/scheduler", ""))
    expect(res.status).toBe(401)
  })
})
