import { NextRequest } from "next/server"

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { hashPassword } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { ensurePasswordResetTable } from "@/lib/password-reset"

import { GET as listResets, DELETE as dismiss } from "../../admin/password-resets/route"
import { PATCH as patchUser } from "../../admin/users/[id]/route"
import { POST as forgot } from "./route"

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const username = `forgot_${suffix}`
const adminName = `forgot_admin_${suffix}`
let userId = 0
let adminId = 0
let adminToken = ""
const originalAllowWrites = process.env.ALLOW_USER_WRITES

function jsonRequest(url: string, method: string, body?: unknown, cookie?: string) {
  return new NextRequest(`http://localhost${url}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
}

const originalTrustProxy = process.env.AUTH_TRUST_PROXY

beforeEach(() => {
  delete process.env.AUTH_TRUST_PROXY
})

afterEach(() => {
  if (originalTrustProxy === undefined) delete process.env.AUTH_TRUST_PROXY
  else process.env.AUTH_TRUST_PROXY = originalTrustProxy
})

beforeAll(async () => {
  await ensurePasswordResetTable()
  process.env.ALLOW_USER_WRITES = "1"
  const user = await prisma.user.create({
    data: {
      username,
      name: "忘密测试",
      passwordHash: await hashPassword("old-pass-1"),
      role: "viewer",
      status: "approved",
    },
  })
  userId = user.id
  const admin = await prisma.user.create({
    data: {
      username: adminName,
      name: "忘密管理员",
      passwordHash: await hashPassword("admin-pass-1"),
      role: "admin",
      status: "approved",
    },
  })
  adminId = admin.id
  adminToken = `forgot-admin-${suffix}`
  await prisma.session.create({
    data: { token: adminToken, userId: adminId, expiresAt: new Date(Date.now() + 3600_000) },
  })
})

afterAll(async () => {
  await prisma.$executeRawUnsafe(`DELETE FROM password_reset_request WHERE user_id IN (?, ?)`, userId, adminId)
  await prisma.auditLog.deleteMany({ where: { entityId: String(userId) } })
  await prisma.session.deleteMany({ where: { userId: { in: [userId, adminId] } } })
  await prisma.user.deleteMany({ where: { id: { in: [userId, adminId] } } })
  if (originalAllowWrites === undefined) delete process.env.ALLOW_USER_WRITES
  else process.env.ALLOW_USER_WRITES = originalAllowWrites
})

describe("/api/auth/forgot-password", () => {
  it("空用户名 400；未知账号也回同一句提示（不暴露是否存在）", async () => {
    const empty = await forgot(jsonRequest("/api/auth/forgot-password", "POST", { username: "  " }))
    expect(empty.status).toBe(400)

    const unknown = await forgot(
      jsonRequest("/api/auth/forgot-password", "POST", { username: `nobody_${suffix}` })
    )
    expect(unknown.status).toBe(200)
    const unknownBody = (await unknown.json()) as { ok: boolean; message: string }

    const known = await forgot(jsonRequest("/api/auth/forgot-password", "POST", { username }))
    expect(known.status).toBe(200)
    const knownBody = (await known.json()) as { ok: boolean; message: string }
    expect(knownBody.message).toBe(unknownBody.message)
    await expect(prisma.$queryRawUnsafe(`SELECT id FROM password_reset_request WHERE user_id = ?`, userId)).resolves.toHaveLength(1)
  })

  it("重复提交只保留一条 pending 申请；管理员可列出并忽略", async () => {
    const again = await forgot(jsonRequest("/api/auth/forgot-password", "POST", { username }))
    expect(again.status).toBe(200)
    const rows = await prisma.$queryRawUnsafe<{ id: number }[]>(
      `SELECT id FROM password_reset_request WHERE user_id = ? AND status = 'pending'`,
      userId
    )
    expect(rows).toHaveLength(1)

    const cookie = `pc_sid=${adminToken}`
    const list = await listResets(jsonRequest("/api/admin/password-resets", "GET", undefined, cookie))
    expect(list.status).toBe(200)
    const payload = (await list.json()) as {
      ok: boolean
      requests: { id: number; userId: number; username: string }[]
    }
    expect(payload.requests.some((r) => r.userId === userId && r.username === username)).toBe(true)

    const unauthorized = await listResets(jsonRequest("/api/admin/password-resets", "GET"))
    expect(unauthorized.status).toBe(403)

    const dismissed = await dismiss(
      jsonRequest(`/api/admin/password-resets?id=${payload.requests.find((r) => r.userId === userId)!.id}`, "DELETE", undefined, cookie)
    )
    expect(dismissed.status).toBe(200)
    const left = await prisma.$queryRawUnsafe<{ id: number }[]>(
      `SELECT id FROM password_reset_request WHERE user_id = ?`,
      userId
    )
    expect(left).toHaveLength(0)
  })

  it("管理员重置密码后，该账号的待处理申请自动销账", async () => {
    await forgot(jsonRequest("/api/auth/forgot-password", "POST", { username }))
    const res = await patchUser(
      jsonRequest(`/api/admin/users/${userId}`, "PATCH", { password: "newpass123" }, `pc_sid=${adminToken}`),
      { params: Promise.resolve({ id: String(userId) }) }
    )
    expect(res.status).toBe(200)
    const left = await prisma.$queryRawUnsafe<{ id: number }[]>(
      `SELECT id FROM password_reset_request WHERE user_id = ? AND status = 'pending'`,
      userId
    )
    expect(left).toHaveLength(0)
  })

  it("可信反代下（AUTH_TRUST_PROXY=1）同一 IP + 账号 1 分钟内超过 5 次申请返回 429", async () => {
    process.env.AUTH_TRUST_PROXY = "1"
    const spamName = `flood_${suffix}`
    const request = (ip: string) =>
      new NextRequest("http://localhost/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": ip },
        body: JSON.stringify({ username: spamName }),
      })
    for (let i = 0; i < 5; i++) {
      expect((await forgot(request("203.0.113.9"))).status).toBe(200)
    }
    const blocked = await forgot(request("203.0.113.9, 10.0.0.1"))
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get("retry-after")).toBe("60")
    // 换 IP 不受另一 IP 的窗口影响（账号不存在也统一回 200）。
    expect((await forgot(request("203.0.113.10"))).status).toBe(200)
  })

  it("默认不信任转发头：伪造 X-Forwarded-For 绕不过限速", async () => {
    const spamName = `spoof_${suffix}`
    const request = (ip: string) =>
      new NextRequest("http://localhost/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": ip },
        body: JSON.stringify({ username: spamName }),
      })
    const spoofed = ["1.1.1.1", "2.2.2.2", "3.3.3.3", "4.4.4.4", "5.5.5.5"]
    for (const ip of spoofed) {
      expect((await forgot(request(ip))).status).toBe(200)
    }
    // 第 6 次换新 X-Forwarded-For 也照样被限速（key 用 direct，不采信转发头）
    const blocked = await forgot(request("6.6.6.6"))
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get("retry-after")).toBe("60")
  })
})
